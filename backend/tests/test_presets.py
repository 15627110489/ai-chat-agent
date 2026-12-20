"""Integration tests for Role Presets CRUD and validation."""

from __future__ import annotations


async def test_preset_crud_and_validation(client):
    # Create
    res = await client.post(
        "/api/presets",
        json={
            "name": "资深全栈工程师",
            "description": "专注代码架构与最佳实践",
            "system_prompt": "你是一名资深全栈工程师，请给出简洁可靠的实现方案。",
            "default_temperature": 0.3,
        },
    )
    assert res.status_code == 201
    created = res.json()
    preset_id = created["id"]
    assert created["name"] == "资深全栈工程师"
    assert created["default_temperature"] == 0.3

    # List
    res = await client.get("/api/presets")
    assert res.status_code == 200
    assert len(res.json()) == 1

    # Update
    res = await client.put(
        f"/api/presets/{preset_id}",
        json={"name": "架构师", "default_temperature": 0.5},
    )
    assert res.status_code == 200
    assert res.json()["name"] == "架构师"
    assert res.json()["default_temperature"] == 0.5

    # Invalid temperature rejected
    res = await client.post(
        "/api/presets",
        json={
            "name": "Bad Temp",
            "system_prompt": "test",
            "default_temperature": 2.5,
        },
    )
    assert res.status_code == 422

    # Delete
    res = await client.delete(f"/api/presets/{preset_id}")
    assert res.status_code == 204
    res = await client.get("/api/presets")
    assert res.json() == []
