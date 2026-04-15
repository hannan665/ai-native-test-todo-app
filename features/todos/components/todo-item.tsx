"use client";

import { useEffect, useRef, useState } from "react";
import type { Todo } from "../types";

interface Props {
  todo: Todo;
  onToggle: (todo: Todo) => void | Promise<void>;
  onEdit: (todo: Todo, nextTitle: string) => void | Promise<void>;
  onDelete: (todo: Todo) => void | Promise<void>;
}

export function TodoItem({ todo, onToggle, onEdit, onDelete }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(todo.title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  function commitEdit() {
    setEditing(false);
    if (draft.trim() && draft.trim() !== todo.title) onEdit(todo, draft);
    else setDraft(todo.title);
  }

  return (
    <li
      className={`group flex items-center gap-3 px-4 py-3 border border-gray-200 dark:border-gray-800 rounded-lg transition-colors ${
        todo.id.startsWith("temp-") ? "opacity-60" : ""
      }`}
    >
      <button
        onClick={() => onToggle(todo)}
        className="flex-shrink-0 w-5 h-5 rounded border-2 border-gray-400 dark:border-gray-600 flex items-center justify-center hover:border-foreground transition-colors"
        aria-label={todo.isCompleted ? "Mark incomplete" : "Mark complete"}
      >
        {todo.isCompleted && (
          <svg className="w-3 h-3 text-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        )}
      </button>

      {editing ? (
        <input
          ref={inputRef}
          value={draft}
          maxLength={500}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitEdit();
            else if (e.key === "Escape") {
              setDraft(todo.title);
              setEditing(false);
            }
          }}
          className="flex-1 px-2 py-1 border border-gray-300 dark:border-gray-700 rounded bg-transparent focus:outline-none focus:ring-2 focus:ring-foreground/20"
        />
      ) : (
        <button
          type="button"
          onDoubleClick={() => setEditing(true)}
          className={`flex-1 text-left truncate ${
            todo.isCompleted ? "line-through text-gray-400 dark:text-gray-600" : ""
          }`}
          title="Double-click to edit"
        >
          {todo.title}
        </button>
      )}

      {!editing && (
        <button
          onClick={() => setEditing(true)}
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 flex-shrink-0 text-gray-400 hover:text-foreground transition"
          aria-label="Edit todo"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
        </button>
      )}
      <button
        onClick={() => onDelete(todo)}
        className="flex-shrink-0 text-gray-400 hover:text-red-500 dark:hover:text-red-400 transition-colors p-1"
        aria-label="Delete todo"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
      </button>
    </li>
  );
}
