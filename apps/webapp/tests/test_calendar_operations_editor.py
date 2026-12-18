from dataclasses import replace
from pathlib import Path
from urllib.parse import urlsplit
from uuid import UUID

import pytest
from httpx import ASGITransport, AsyncClient
from playwright.sync_api import expect, sync_playwright

from competence_hub_api.main import create_app
from competence_hub_api.portal.calendar import CalendarCoach, CalendarService
from competence_hub_api.portal.postgres_calendar import PostgresCalendarRepository

from test_calendar_api import (
    COACH_ID, CURSOR_KEY, NOW, OFFER_ID, ORIGIN, SESSION_COOKIE_NAME, SESSION_TOKEN,
    TOPIC_ID, FakeCalendarRepository, FakeSessionRepository, detail, draft_payload, mutation_headers,
)
from test_postgres_calendar import FakeEngine, FakeResult, revision_row

BASE = "/api/v1/portal/calendar"
OFFER = f"{BASE}/offers/{OFFER_ID}"
OTHER_COACH = UUID(int=211)
REQUEST_ID = UUID(int=212)
EDITOR = ("operations_editor",)


@pytest.fixture
def anyio_backend():
    return "asyncio"


class EditorRepository(FakeCalendarRepository):
    async def list_author_coaches(self):
        self.calls.append(("list_author_coaches", {}))
        return (CalendarCoach(COACH_ID, "Coach A"), CalendarCoach(OTHER_COACH, "Coach B"))

    async def list_topics_for_coach(self, **values):
        return await self.list_topics(**values)


def api(repository, roles=EDITOR, *, enabled=True):
    app = create_app(
        session_repository=FakeSessionRepository(roles),
        calendar_service=CalendarService(repository, operations_editor_enabled=enabled),
        calendar_cursor_hmac_key=CURSOR_KEY,
        allowed_origin=ORIGIN,
        clock=lambda: NOW,
    )
    return AsyncClient(
        transport=ASGITransport(app=app), base_url=ORIGIN,
        cookies={SESSION_COOKIE_NAME: SESSION_TOKEN},
    )


@pytest.mark.anyio
async def test_editor_author_workflow_has_scoped_capabilities_and_no_review_projection():
    repository = EditorRepository()
    repository.detail = replace(detail(), published_revision=detail(status="published").current_revision)
    async with api(repository) as client:
        capabilities = await client.get(f"{BASE}/capabilities")
        coaches = await client.get(f"{BASE}/coaches")
        assert coaches.json() == {"items": [
            {"id": str(COACH_ID), "display_name": "Coach A"},
            {"id": str(OTHER_COACH), "display_name": "Coach B"},
        ]}
        assert coaches.headers["cache-control"] == "no-store"
        assert (await client.get(f"{BASE}/topics")).status_code == 400
        topics = await client.get(f"{BASE}/topics", params={"coach_id": str(COACH_ID)})
        assert topics.json() == {"items": [{"id": str(TOPIC_ID), "name": "Synthetic Topic"}]}

        headers = mutation_headers(**{"If-Match": '"v1"'})
        for coach_id in (COACH_ID, OTHER_COACH):
            repository.detail = replace(repository.detail, offer=replace(
                repository.detail.offer, coach_id=coach_id
            ))
            payload = {"coach_id": str(coach_id), "client_request_id": str(coach_id), "draft": draft_payload()}
            created = await client.post(f"{BASE}/offers", headers=headers, json=payload)
            assert created.status_code == 201
            assert created.json()["coach_id"] == str(coach_id)
            assert created.headers["etag"] == '"v1"'
            listed = await client.get(f"{BASE}/offers", params={"coach_id": str(coach_id)})
            assert listed.status_code == 200
            assert listed.json()["items"][0]["coach_id"] == str(coach_id)
        read = await client.get(OFFER)
        updated = await client.patch(f"{OFFER}/draft", headers=headers, json=draft_payload())
        repository.detail = replace(repository.detail, current_revision=detail(status="in_review").current_revision)
        submitted = await client.post(f"{OFFER}/submit", headers=headers)
        assert submitted.json()["current_revision"]["workflow_status"] == "in_review"
        for response in (created, read, updated, submitted):
            assert response.status_code in (200, 201)
            assert not {"review_decision", "published_revision", "created_by_user_id", "client_request_id"} & response.json().keys()

    assert capabilities.json() == {
        "can_prepare_offers_across_coaches": True,
        "can_manage_own_offers": False,
        "can_review_offers": False,
        "can_administer_offers": False,
        "can_withdraw_offers": False,
    }
    assert repository.calls[1] == ("list_topics", {"coach_id": COACH_ID})
    for name, args in repository.calls[2:]:
        assert name in {"create_offer", "list_offers", "get_offer", "update_draft", "submit_offer"}
        assert args["allow_any_coach"] is True


@pytest.mark.anyio
async def test_editor_denials_happen_before_repository_access():
    repository = EditorRepository()
    async with api(repository) as client:
        headers = mutation_headers(**{"If-Match": '"v1"'})
        payload = {"client_request_id": str(REQUEST_ID), "draft": draft_payload()}
        assert (await client.post(f"{BASE}/offers", headers=headers, json=payload)).status_code == 400
        payload["coach_id"] = str(COACH_ID)
        assert (await client.post(f"{BASE}/offers", json=payload)).status_code == 403
        for path, body in (
            (f"{OFFER}/review-decisions", {"outcome": "published"}),
            (f"{OFFER}/withdraw", None),
        ):
            assert (await client.post(path, headers=headers, json=body)).status_code == 403
        assert (await client.get(f"{BASE}/review-queue")).status_code == 403
        reassignment = {**draft_payload(), "coach_id": str(OTHER_COACH)}
        assert (await client.patch(f"{OFFER}/draft", headers=headers, json=reassignment)).status_code == 400
        assert (await client.get("/api/v1/calendar/coaches")).status_code == 404
    assert repository.calls == []


@pytest.mark.anyio
@pytest.mark.parametrize(("roles", "enabled", "status"), [
    (EDITOR, False, 403), (("operations_editor", "admin"), True, 403),
    (("operations_editor", "calendar_reviewer"), True, 403),
    (("operations_editor", "coach"), True, 403), (None, True, 401),
])
async def test_disabled_or_mixed_editor_cannot_access_calendar(roles, enabled, status):
    repository = EditorRepository()
    async with api(repository, roles, enabled=enabled) as client:
        for path in (f"{BASE}/capabilities", f"{BASE}/coaches", f"{BASE}/offers", OFFER, f"{BASE}/review-queue"):
            assert (await client.get(path)).status_code == status
    assert repository.calls == []


@pytest.mark.anyio
@pytest.mark.parametrize("role", ["coach", "admin", "calendar_reviewer", "internal"])
async def test_editor_selector_is_not_admitted_by_legacy_calendar_roles(role):
    repository = EditorRepository()
    async with api(repository, (role,)) as client:
        assert (await client.get(f"{BASE}/coaches")).status_code == 403
        assert (await client.get(f"{BASE}/topics", params={"coach_id": str(COACH_ID)})).status_code == 403
    assert repository.calls == []


@pytest.mark.anyio
async def test_editor_selectors_bind_coach_and_only_project_active_assigned_topics():
    engine = FakeEngine([
        FakeResult(rows=[{"id": COACH_ID, "display_name": "Coach A", "internal_availability": "private"}]),
        FakeResult(rows=[{"id": TOPIC_ID, "name": "Approved topic"}]),
    ])
    repository = PostgresCalendarRepository(engine)
    assert await repository.list_author_coaches() == (CalendarCoach(COACH_ID, "Coach A"),)
    assert (await repository.list_topics_for_coach(coach_id=COACH_ID))[0].id == TOPIC_ID
    (coaches_sql, _), (topics_sql, bindings) = engine.connection.executed
    assert "SELECT coach.id, coach.display_name" in str(coaches_sql)
    assert "coach_topic.coach_id = coach.id AND topic.active" in str(coaches_sql)
    assert "coach_topic.coach_id = :coach_id AND topic.active" in str(topics_sql)
    assert bindings == {"coach_id": COACH_ID}


@pytest.mark.anyio
@pytest.mark.parametrize("operation", ["create", "update", "submit"])
async def test_editor_cannot_write_with_a_topic_not_approved_for_the_assigned_coach(operation):
    assigned = replace(detail().offer, coach_id=OTHER_COACH)
    if operation == "create":
        results = [FakeResult(), FakeResult(), FakeResult(scalar=assigned.coach_id), FakeResult(scalar=False)]
    else:
        results = [
            FakeResult(row=vars(assigned)), FakeResult(row=revision_row()), FakeResult(),
            FakeResult(scalar=False),
        ]
    engine = FakeEngine(results)
    async with api(PostgresCalendarRepository(engine)) as client:
        headers = mutation_headers(**{"If-Match": '"v1"'})
        if operation == "create":
            response = await client.post(f"{BASE}/offers", headers=headers, json={
                "coach_id": str(assigned.coach_id), "client_request_id": str(REQUEST_ID), "draft": draft_payload(),
            })
        elif operation == "update":
            response = await client.patch(f"{OFFER}/draft", headers=headers, json=draft_payload())
        else:
            response = await client.post(f"{OFFER}/submit", headers=headers)
    assert response.status_code == 400
    assert response.json()["field_errors"] == [{"field": "topic_id", "code": "required"}]
    assert engine.connection.executed[-1][1]["coach_id"] == OTHER_COACH
    assert len(engine.connection.executed) == 4


@pytest.mark.parametrize("width", [390, 1440])
def test_editor_form_scopes_topics_and_locks_existing_coach(width):
    assets = Path(__file__).parents[1] / "src/competence_hub_api/portal_ui"
    types = {
        "index.html": "text/html", "styles.css": "text/css",
        "calendar-form.mjs": "text/javascript", "calendar-picker.js": "text/javascript",
        "datepicker-v134.js": "text/javascript", "datepicker-de-v134.js": "text/javascript",
        "datepicker-v134.css": "text/css",
    }

    def serve_asset(route):
        name = urlsplit(route.request.url).path.removeprefix("/portal/") or "index.html"
        if name not in types:
            route.abort()
            return
        content = (assets / name).read_text(encoding="utf-8")
        if name == "index.html":
            content = content.replace(
                '<script type="module" src="/portal/app.js"></script>',
                '''<script type="module">
                import { createCalendarForm } from "./calendar-form.mjs";
                window.formFixture = createCalendarForm(document.querySelector("#calendar-offer-form"));
                </script>''',
            )
        route.fulfill(status=200, body=content, content_type=types[name])

    with sync_playwright() as pw, pw.firefox.launch(headless=True) as browser:
        page = browser.new_page(viewport={"width": width, "height": 900})
        page.route("**/*", serve_asset)
        page.goto("https://calendar-ui.example.invalid/portal/")
        page.wait_for_function("Boolean(window.formFixture)")
        page.evaluate('''() => {
            document.querySelector('#calendar-offer-dialog').showModal();
            document.querySelector('#calendar-title').value = 'Synthetic Workshop';
            window.coaches = [{id:'a', display_name:'Coach A'}, {id:'b', display_name:'Coach B'}];
            window.pendingTopics = {};
            formFixture.configureCoachSelection({
                coaches, loadTopics: id => new Promise(resolve => pendingTopics[id] = resolve)
            });
            formFixture.show(formFixture.validate().errors);
        }''')
        coach, topic = page.get_by_label("Coach *", exact=True), page.locator("#calendar-topic")
        expect(coach).to_be_focused()
        expect(page.locator("#calendar-coach-error")).to_be_visible()
        coach.select_option("a")
        coach.select_option("b")
        page.evaluate("pendingTopics.b([{id:'topic-b', name:'Topic B'}])")
        expect(topic.locator('option[value="topic-b"]')).to_have_count(1)
        topic.select_option("topic-b")
        page.evaluate("pendingTopics.a([{id:'topic-a', name:'Topic A'}])")
        expect(topic).to_have_value("topic-b")
        expect(topic.locator('option[value="topic-a"]')).to_have_count(0)
        assert page.evaluate("formFixture.selectedCoachId()") == "b"
        assert not page.evaluate('Object.hasOwn(formFixture.validate().payload, "coach_id")')

        page.evaluate('''() => formFixture.configureCoachSelection({
            fixedCoach: coaches[0], topicId: 'topic-a',
            loadTopics: async id => [{id:'topic-' + id, name:'Topic A'}]
        })''')
        expect(coach).to_be_hidden()
        expect(page.get_by_text("Coach: Coach A")).to_be_visible()
        expect(topic).to_have_value("topic-a")
        assert page.evaluate("formFixture.selectedCoachId()") == ""
        assert page.locator("#calendar-offer-dialog").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        page.evaluate("formFixture.reset()")
        expect(page.get_by_text("Coach: Coach A")).to_have_count(0)
