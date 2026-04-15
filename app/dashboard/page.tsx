import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth-helpers";
import { listTodos } from "@/server/services/todo.service";
import { TodoDashboard } from "@/features/todos/components/todo-dashboard";
import { SignOutButton } from "./sign-out-button";
import { ThemeToggle } from "@/lib/theme";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/auth/sign-in");

  const todos = await listTodos(session.user.id);

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-gray-200 dark:border-gray-800">
        <div className="max-w-2xl mx-auto w-full px-4 py-4 flex items-center justify-between">
          <h1 className="text-lg font-semibold">Secure Todo</h1>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500 dark:text-gray-400 hidden sm:inline">
              {session.user.email}
            </span>
            <ThemeToggle />
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-2xl mx-auto w-full px-4 py-8">
        <TodoDashboard initialTodos={todos} />
      </main>
    </div>
  );
}
