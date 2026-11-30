import os
import socket
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from scripts.local_calendar_postgres import LocalCalendarPostgres, ENV_NAMES, DOCKER


def test_local_container_has_explicit_local_engine_and_refuses_existing_database_configuration(monkeypatch):
    assert DOCKER[1:] == ["--host", "npipe:////./pipe/dockerDesktopLinuxEngine"]
    for name in ENV_NAMES:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv(ENV_NAMES[0], "must-not-be-read")
    fixture = LocalCalendarPostgres()
    monkeypatch.setattr(fixture,"command",lambda *args,**kwargs:pytest.fail("No Docker action permitted"))
    with pytest.raises(RuntimeError,match="Refusing existing"):
        fixture.__enter__()


def test_local_container_never_reuses_an_occupied_port(monkeypatch):
    for name in ENV_NAMES:
        monkeypatch.delenv(name, raising=False)
    with socket.socket() as existing:
        try:
            existing.bind(("127.0.0.1",55433))
        except OSError:
            pytest.skip("Dedicated local port is already occupied; do not touch its owner")
        existing.listen()
        fixture=LocalCalendarPostgres()
        monkeypatch.setattr(fixture,"command",lambda *args,**kwargs:pytest.fail("No Docker action permitted"))
        with pytest.raises(OSError):
            fixture.__enter__()


@pytest.mark.parametrize("binding", ["127.0.0.1:58765", "0.0.0.0:58765", "127.0.0.1:55432",
                                    "127.0.0.1:58765\n[::]:58765"])
def test_automatic_port_requires_one_owned_loopback_binding(monkeypatch, binding):
    for name in ENV_NAMES:
        monkeypatch.delenv(name, raising=False)
    fixture = LocalCalendarPostgres(automatic_port=True)
    calls = []
    probe = MagicMock()
    probe.getsockname.return_value = ("127.0.0.1", 58765)
    probe.__enter__.return_value = probe
    monkeypatch.setattr(socket, "socket", lambda: probe)

    def command(*args, **kwargs):
        calls.append(args)
        if args[:2] == ("volume", "inspect"):
            return SimpleNamespace(returncode=1, stdout="")
        if args[:2] == ("volume", "create"):
            return SimpleNamespace(returncode=0, stdout=args[-1])
        if args[0] == "create":
            return SimpleNamespace(returncode=0, stdout="a" * 64)
        if args[0] == "port":
            return SimpleNamespace(returncode=0, stdout=binding)
        return SimpleNamespace(returncode=0, stdout="")

    monkeypatch.setattr(fixture, "command", command)
    if binding == "127.0.0.1:58765":
        with fixture:
            assert fixture.port == 58765
            assert fixture.owns_connection(tuple(os.environ[name] for name in ENV_NAMES))
            assert not fixture.owns_connection(("unrelated", "connection"))
    else:
        with pytest.raises(RuntimeError, match="binding|Unsafe"):
            with fixture:
                pytest.fail("Unsafe database must never be used")
        assert not any(call[0] == "exec" for call in calls)
    probe.bind.assert_called_once_with(("127.0.0.1", 0))
    assert any("127.0.0.1:58765:5432" in call for call in calls)
    assert fixture.removed and fixture.volume_removed
    assert not fixture.owns_connection(None)


def test_cleanup_only_removes_confirmed_owned_container_identity(monkeypatch):
    fixture=LocalCalendarPostgres()
    fixture.container="unknown-untrusted-value"
    monkeypatch.setattr(fixture,"command",lambda *args,**kwargs:pytest.fail("Unknown container must not be removed"))
    fixture.__exit__(None,None,None)
    assert not fixture.removed


def test_restart_waits_for_tcp_not_the_images_temporary_unix_server(monkeypatch):
    fixture=LocalCalendarPostgres(); fixture.container="a"*64; fixture.volume="owned"; fixture.port=58765
    calls=[]
    def command(*args,**kwargs):
        calls.append(args); return SimpleNamespace(returncode=0, stdout="127.0.0.1:58765")
    monkeypatch.setattr(fixture,"command",command)
    fixture.restart()
    assert calls[1] == ("exec",fixture.container,"pg_isready","-h","127.0.0.1","-U","postgres")
    assert calls[2] == ("port", fixture.container, "5432/tcp")
