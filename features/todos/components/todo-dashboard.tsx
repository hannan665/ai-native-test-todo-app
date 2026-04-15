"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Todo } from "../types";
import { useToast } from "@/lib/toast";
import { TodoItem } from "./todo-item";

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

async function parse<T>(res: Response): Promise<ApiResponse<T>> {
  try {
    return (await res.json()) as ApiResponse<T>;
  } catch {
    return { success: false, error: `HTTP ${res.status}` };
  }
}

interface Props {
  initialTodos: Todo[];
}

export function TodoDashboard({ initialTodos }: Props) {
  const [todos, setTodos] = useState(initialTodos);
  const [title, setTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  // Global shortcut: `/` focuses the add-todo input (unless already typing).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      e.preventDefault();
      inputRef.current?.focus();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleAdd = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = title.trim();
      if (!trimmed || adding) return;

      setAdding(true);
      const tempId = `temp-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      const optimistic: Todo = {
        id: tempId,
        title: trimmed,
        isCompleted: false,
        createdAt: now,
        updatedAt: now,
      };
      setTodos((t) => [optimistic, ...t]);
      setTitle("");

      const res = await fetch("/api/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      const json = await parse<Todo>(res);

      if (!res.ok || !json.success || !json.data) {
        setTodos((t) => t.filter((x) => x.id !== tempId));
        toast.show(json.error ?? "Failed to add todo", "error");
        setAdding(false);
        return;
      }
      const created = json.data;
      setTodos((t) => t.map((x) => (x.id === tempId ? created : x)));
      setAdding(false);
    },
    [title, adding, toast]
  );

  const handleToggle = useCallback(
    async (todo: Todo) => {
      const prev = todo.isCompleted;
      setTodos((t) => t.map((x) => (x.id === todo.id ? { ...x, isCompleted: !prev } : x)));
      const res = await fetch(`/api/todos/${todo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted: !prev }),
      });
      if (!res.ok) {
        setTodos((t) => t.map((x) => (x.id === todo.id ? { ...x, isCompleted: prev } : x)));
        const json = await parse<Todo>(res);
        toast.show(json.error ?? "Failed to update", "error");
      }
    },
    [toast]
  );

  const handleEdit = useCallback(
    async (todo: Todo, nextTitle: string) => {
      const trimmed = nextTitle.trim();
      if (!trimmed || trimmed === todo.title) return;
      const prev = todo.title;
      setTodos((t) => t.map((x) => (x.id === todo.id ? { ...x, title: trimmed } : x)));
      const res = await fetch(`/api/todos/${todo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      if (!res.ok) {
        setTodos((t) => t.map((x) => (x.id === todo.id ? { ...x, title: prev } : x)));
        const json = await parse<Todo>(res);
        toast.show(json.error ?? "Failed to save edit", "error");
      }
    },
    [toast]
  );

  const handleDelete = useCallback(
    async (todo: Todo) => {
      const snapshot = todos;
      setTodos((t) => t.filter((x) => x.id !== todo.id));
      const res = await fetch(`/api/todos/${todo.id}`, { method: "DELETE" });
      if (!res.ok) {
        setTodos(snapshot);
        const json = await parse<unknown>(res);
        toast.show(json.error ?? "Failed to delete", "error");
      }
    },
    [todos, toast]
  );

  return (
    <div className="space-y-6">
      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          ref={inputRef}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs to be done?  (press / to focus)"
          maxLength={500}
          className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-700 rounded-lg bg-transparent focus:outline-none focus:ring-2 focus:ring-foreground/20"
          disabled={adding}
        />
        <button
          type="submit"
          disabled={adding || !title.trim()}
          className="px-4 py-2 bg-foreground text-background rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50 whitespace-nowrap"
        >
          Add
        </button>
      </form>

      {todos.length === 0 ? (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <p className="text-lg">No todos yet</p>
          <p className="text-sm mt-1">Add one above to get started.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {todos.map((todo) => (
            <TodoItem
              key={todo.id}
              todo={todo}
              onToggle={handleToggle}
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
