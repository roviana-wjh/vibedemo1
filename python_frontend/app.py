from __future__ import annotations

import os
from datetime import date, datetime
from typing import Any

import requests
import streamlit as st


API_BASE_URL = os.getenv("API_BASE_URL", "http://localhost:8081")


st.set_page_config(page_title="食品过期提醒", page_icon="🥫", layout="wide")


def api_request(method: str, path: str, **kwargs: Any) -> dict[str, Any]:
    url = f"{API_BASE_URL}{path}"
    try:
        response = requests.request(method, url, timeout=8, **kwargs)
    except requests.RequestException as exc:
        raise RuntimeError(f"无法连接后端服务：{exc}") from exc

    try:
        body = response.json()
    except ValueError as exc:
        raise RuntimeError("后端返回了无法解析的响应") from exc

    if not response.ok or not body.get("success"):
        message = body.get("message") or f"请求失败：HTTP {response.status_code}"
        errors = body.get("errors")
        if isinstance(errors, dict) and errors:
            details = "；".join(str(value) for value in errors.values())
            message = f"{message}：{details}"
        raise RuntimeError(message)

    return body


def parse_date(value: str) -> date | None:
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return None


def days_left(expiry_date: str) -> int:
    parsed = parse_date(expiry_date)
    if parsed is None:
        return 9999
    return (parsed - date.today()).days


def risk_label(days: int) -> tuple[str, str]:
    if days < 0:
        return "已过期", "#b42318"
    if days == 0:
        return "今天过期", "#b54708"
    if days <= 3:
        return f"剩余 {days} 天", "#c2410c"
    if days <= 7:
        return f"剩余 {days} 天", "#a16207"
    return f"剩余 {days} 天", "#047857"


def load_items() -> list[dict[str, Any]]:
    return api_request("GET", "/api/items").get("data", [])


def load_profile() -> dict[str, Any]:
    return api_request("GET", "/api/profile").get("data", {})


def render_header() -> None:
    st.markdown(
        """
        <style>
        .block-container { padding-top: 2rem; max-width: 1180px; }
        .app-title { font-size: 2.2rem; font-weight: 800; margin-bottom: 0.25rem; }
        .muted { color: #667085; }
        .risk-chip {
            display: inline-block;
            border-radius: 999px;
            color: white;
            font-size: 0.82rem;
            font-weight: 700;
            padding: 0.2rem 0.6rem;
        }
        .food-card {
            border: 1px solid #dde3da;
            border-radius: 8px;
            padding: 1rem;
            margin-bottom: 0.75rem;
            background: white;
        }
        </style>
        <div class="app-title">食品过期提醒</div>
        <div class="muted">本地 Python 前端，连接 Gin + SQLite 后端。</div>
        """,
        unsafe_allow_html=True,
    )


def render_items_page() -> None:
    left, right = st.columns([0.9, 1.4], gap="large")

    with left:
        st.subheader("添加商品")
        with st.form("item_form", clear_on_submit=True):
            name = st.text_input("名称")
            category = st.text_input("分类")
            quantity = st.text_input("数量")
            production_date = st.date_input("生产日期", value=None)
            expiry_date = st.date_input("过期日期", value=None)
            notes = st.text_area("备注", height=90)
            submitted = st.form_submit_button("添加商品", use_container_width=True)

        if submitted:
            payload = {
                "name": name.strip(),
                "category": category.strip(),
                "quantity": quantity.strip(),
                "productionDate": production_date.isoformat() if production_date else "",
                "expiryDate": expiry_date.isoformat() if expiry_date else "",
                "notes": notes.strip(),
            }
            try:
                api_request("POST", "/api/items", json=payload)
                st.success("商品已添加。")
                st.rerun()
            except RuntimeError as exc:
                st.error(str(exc))

    with right:
        col_title, col_refresh = st.columns([1, 0.25])
        with col_title:
            st.subheader("食品清单")
        with col_refresh:
            if st.button("刷新", use_container_width=True):
                st.rerun()

        try:
            items = sorted(load_items(), key=lambda item: days_left(item.get("expiryDate", "")))
        except RuntimeError as exc:
            st.error(str(exc))
            return

        if not items:
            st.info("还没有商品，先添加一个。")
            return

        for item in items:
            days = days_left(item.get("expiryDate", ""))
            label, color = risk_label(days)
            with st.container(border=True):
                title_col, action_col = st.columns([1, 0.18])
                with title_col:
                    st.markdown(f"### {item.get('name') or '未命名商品'}")
                    st.markdown(
                        f'<span class="risk-chip" style="background:{color}">{label}</span>',
                        unsafe_allow_html=True,
                    )
                    st.caption(f"{item.get('category') or '未分类'} · {item.get('quantity') or '未填写数量'}")
                    st.write(f"过期日期：{item.get('expiryDate') or '未填写'}")
                    if item.get("notes"):
                        st.write(item["notes"])
                with action_col:
                    if st.button("删除", key=f"delete-{item.get('id')}", use_container_width=True):
                        try:
                            api_request("DELETE", f"/api/items/{item.get('id')}")
                            st.success("商品已删除。")
                            st.rerun()
                        except RuntimeError as exc:
                            st.error(str(exc))


def render_profile_page() -> None:
    st.subheader("用户资料")
    try:
        profile = load_profile()
    except RuntimeError as exc:
        st.error(str(exc))
        return

    with st.form("profile_form"):
        name = st.text_input("昵称", value=profile.get("name", ""))
        email = st.text_input("邮箱", value=profile.get("email", ""), disabled=True)
        phone = st.text_input("手机", value=profile.get("phone", ""))
        avatar_url = st.text_input("头像链接", value=profile.get("avatarUrl", ""))
        bio = st.text_area("个人简介", value=profile.get("bio", ""), height=120)
        submitted = st.form_submit_button("保存资料", use_container_width=True)

    if avatar_url:
        st.image(avatar_url, width=96)

    if submitted:
        payload = {
            "name": name.strip(),
            "avatarUrl": avatar_url.strip(),
            "phone": phone.strip(),
            "bio": bio.strip(),
        }
        try:
            api_request("PUT", "/api/profile", json=payload)
            st.success("资料已保存。")
            st.rerun()
        except RuntimeError as exc:
            st.error(str(exc))


def main() -> None:
    render_header()
    page = st.tabs(["食品清单", "用户资料"])
    with page[0]:
        render_items_page()
    with page[1]:
        render_profile_page()


if __name__ == "__main__":
    main()
