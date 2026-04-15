import Link from "next/link";

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4">
      <div className="text-center max-w-md">
        <h1 className="text-4xl font-bold tracking-tight mb-4">Secure Todo</h1>
        <p className="text-lg text-gray-600 dark:text-gray-400 mb-8">
          Your tasks, encrypted at rest. Simple, secure, and private.
        </p>
        <div className="flex gap-4 justify-center">
          <Link
            href="/auth/sign-in"
            className="px-6 py-2.5 bg-foreground text-background rounded-lg font-medium hover:opacity-90 transition-opacity"
          >
            Sign In
          </Link>
          <Link
            href="/auth/sign-up"
            className="px-6 py-2.5 border border-gray-300 dark:border-gray-700 rounded-lg font-medium hover:bg-gray-100 dark:hover:bg-gray-900 transition-colors"
          >
            Sign Up
          </Link>
        </div>
      </div>
    </main>
  );
}
