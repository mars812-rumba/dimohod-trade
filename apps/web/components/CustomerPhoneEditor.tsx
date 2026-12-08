"use client";

import { Pencil, Phone } from "lucide-react";
import { useId, useRef, useState } from "react";
import styles from "./AdminCustomerManager.module.css";

type Contact = { method: "phone" | "max" | "whatsapp" | "telegram" | "email"; value: string };

export function CustomerPhoneEditor({ customerId, phone, onSaved }: {
  customerId: string;
  phone: string;
  onSaved: (contacts: Contact[], updatedAt: string) => void;
}) {
  const id = useId();
  const sending = useRef(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(phone);
  const [expectedPhone, setExpectedPhone] = useState(phone);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function cancel() {
    if (sending.current) return;
    setDraft(phone);
    setEditing(false);
    setError("");
  }

  async function save() {
    if (sending.current) return;
    sending.current = true;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";
      const response = await fetch(`${base}/api/v1/admin/customers/${customerId}/phone`, {
        method: "PATCH", credentials: "include", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: draft.trim(), expected_phone: expectedPhone }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(response.status === 401
          ? "Сессия истекла. Войдите заново; телефон не сохранён."
          : typeof data?.detail === "string" ? data.detail : "Не удалось сохранить телефон. Попробуйте ещё раз.");
      }
      if (!Array.isArray(data?.contacts) || typeof data?.updated_at !== "string") {
        throw new Error("Не удалось подтвердить сохранение телефона. Обновите список клиентов.");
      }
      setEditing(false);
      setMessage(draft.trim() ? "Телефон сохранён" : "Телефон удалён");
      onSaved(data.contacts, data.updated_at);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось сохранить телефон");
    } finally {
      sending.current = false;
      setSaving(false);
    }
  }

  return <div className={`${styles.customerNameEditor} ${styles.customerPhoneEditor}`}>
    <div className={styles.phoneHeading}>
      {phone ? <a href={`tel:${phone.replace(/[^+\d]/g, "")}`}><Phone aria-hidden size={17} />{phone}</a> : null}
      {!editing ? <button className={styles.editNameButton}
        aria-label={phone ? `Редактировать телефон: ${phone}` : "Добавить телефон"}
        onClick={() => {
          setDraft(phone); setExpectedPhone(phone); setError(""); setMessage(""); setEditing(true);
        }} type="button"><Pencil aria-hidden size={17} />{!phone ? "Добавить телефон" : null}</button> : null}
    </div>
    {editing ? <form aria-busy={saving} onSubmit={event => { event.preventDefault(); void save(); }}>
      <label htmlFor={id}>Номер телефона</label>
      <input autoFocus autoComplete="tel" disabled={saving} id={id} maxLength={40}
        value={draft} type="tel" aria-invalid={Boolean(error)}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        onChange={event => setDraft(event.target.value)}
        onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); cancel(); } }} />
      <small id={`${id}-hint`}>Пустое поле уберёт телефон из карточки. Имя, другие способы связи и сметы не изменятся.</small>
      {error ? <p id={`${id}-error`} role="alert">{error}</p> : null}
      <div className={styles.nameActions}>
        <button disabled={saving} type="submit">{saving ? "Сохраняем…" : "Сохранить"}</button>
        <button disabled={saving} onClick={cancel} type="button">Отмена</button>
      </div>
    </form> : null}
    <span className={styles.nameStatus} role="status">{message}</span>
  </div>;
}
