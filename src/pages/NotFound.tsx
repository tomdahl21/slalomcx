import { Link } from "react-router";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-8 text-center">
      <div className="flex flex-col gap-4">
        <h1 className="text-4xl font-black">Nobody here by that name.</h1>
        <Link to="/" className="underline">
          Back to everyone
        </Link>
      </div>
    </main>
  );
}
