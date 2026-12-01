'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import type { ManagedCategory } from '@/lib/api';
import type { ApiResult } from '@/lib/api-result';
import { callApi } from '@/lib/browser-api';

const NAME_MAX_LENGTH = 40;
const smallButtonClass =
  'flex min-h-11 min-w-11 items-center justify-center px-3 text-label ring-1 ring-line ring-inset outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:text-disabled';
const nameInputClass =
  'h-11 min-w-0 flex-1 bg-paper px-3 text-body outline-none focus-visible:outline-2 focus-visible:outline-ink';

type CategoryKind = 'EXPENSE' | 'INCOME';

export function CategoryList({
  kind,
  title,
  categories,
}: {
  kind: CategoryKind;
  title: string;
  categories: ManagedCategory[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function run(request: Promise<ApiResult<unknown>>): Promise<boolean> {
    setBusy(true);
    setError(null);
    const result = await request;
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    router.refresh();
    return true;
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !newName.trim()) return;
    if (await run(callApi('POST', '/categories', { kind, name: newName }))) setNewName('');
  }

  function move(index: number, by: -1 | 1) {
    const ids = categories.map((category) => category.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    void run(callApi('PUT', '/categories/order', { kind, ids }));
  }

  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h2 className="border-t-3 border-ink pt-2 text-section-title">{title}</h2>
      {error && (
        <p role="alert" className="text-body text-over">
          {error}
        </p>
      )}
      <ul className="flex flex-col">
        {categories.map((category, index) => (
          <li key={category.id} className="flex flex-col gap-2 border-b border-line py-3">
            {renamingId === category.id ? (
              <RenameForm
                category={category}
                busy={busy}
                onCancel={() => setRenamingId(null)}
                onSave={async (name) => {
                  if (await run(callApi('PATCH', `/categories/${category.id}`, { name }))) setRenamingId(null);
                }}
              />
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span className={`min-w-0 text-body wrap-break-word ${category.hidden ? 'text-ink-2' : ''}`}>
                  {category.name}
                  {category.hidden && <span className="text-caption"> · ซ่อนอยู่</span>}
                  {category.system && <span className="text-caption text-ink-2"> · หมวดของระบบ</span>}
                </span>
                <span className="flex shrink-0 gap-1">
                  <button
                    type="button"
                    aria-label={`เลื่อน ${category.name} ขึ้น`}
                    disabled={busy || index === 0}
                    onClick={() => move(index, -1)}
                    className={smallButtonClass}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`เลื่อน ${category.name} ลง`}
                    disabled={busy || index === categories.length - 1}
                    onClick={() => move(index, 1)}
                    className={smallButtonClass}
                  >
                    ↓
                  </button>
                </span>
              </div>
            )}

            {renamingId !== category.id && deletingId !== category.id && (
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setRenamingId(category.id);
                    setError(null);
                  }}
                  className={smallButtonClass}
                >
                  เปลี่ยนชื่อ
                </button>
                {!category.system && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(callApi('PATCH', `/categories/${category.id}`, { hidden: !category.hidden }))}
                    className={smallButtonClass}
                  >
                    {category.hidden ? 'เลิกซ่อน' : 'ซ่อน'}
                  </button>
                )}
                {!category.system && !category.hasEntries && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDeletingId(category.id)}
                    className={`${smallButtonClass} text-over`}
                  >
                    ลบ
                  </button>
                )}
              </div>
            )}

            {deletingId === category.id && (
              <div role="group" aria-label={`ยืนยันการลบ ${category.name}`} className="flex flex-col gap-2">
                <p className="text-body">ลบหมวด “{category.name}” ถาวร</p>
                <div className="flex gap-1">
                  <button type="button" disabled={busy} onClick={() => setDeletingId(null)} className={smallButtonClass}>
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      await run(callApi('DELETE', `/categories/${category.id}`));
                      setDeletingId(null);
                    }}
                    className={`${smallButtonClass} bg-over-soft text-over`}
                  >
                    ยืนยันลบ
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="flex items-center gap-2">
        <input
          aria-label={`ชื่อ${title}ใหม่`}
          placeholder="ชื่อหมวดใหม่"
          autoComplete="off"
          maxLength={NAME_MAX_LENGTH}
          value={newName}
          onChange={(event) => {
            setNewName(event.target.value);
            setError(null);
          }}
          className={nameInputClass}
        />
        <button type="submit" disabled={busy || !newName.trim()} className={`${smallButtonClass} bg-primary ring-0 disabled:bg-paper`}>
          เพิ่ม
        </button>
      </form>
    </section>
  );
}

function RenameForm({
  category,
  busy,
  onCancel,
  onSave,
}: {
  category: ManagedCategory;
  busy: boolean;
  onCancel: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(category.name);
  const unchanged = name.trim() === category.name;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || unchanged || !name.trim()) return;
    onSave(name);
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-1">
      <input
        aria-label={`ชื่อใหม่ของ ${category.name}`}
        autoComplete="off"
        maxLength={NAME_MAX_LENGTH}
        value={name}
        onChange={(event) => setName(event.target.value)}
        className={nameInputClass}
      />
      <button type="button" disabled={busy} onClick={onCancel} className={smallButtonClass}>
        ยกเลิก
      </button>
      <button type="submit" disabled={busy || unchanged || !name.trim()} className={`${smallButtonClass} bg-primary ring-0 disabled:bg-paper`}>
        บันทึก
      </button>
    </form>
  );
}
