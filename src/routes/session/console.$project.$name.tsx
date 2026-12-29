import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/session/console/$project/$name")({
	component: RouteComponent,
});

function RouteComponent() {
	return <div>Hello "/session/console/$project/$name"!</div>;
}
