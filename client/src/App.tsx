import { lazy, Suspense } from "react";
import { Route, Switch } from "wouter";
import Home from "./pages/Home";
import Privacy from "./pages/Privacy";
import { Spinner, Toaster } from "./components/ui";

const Admin = lazy(() => import("./pages/admin/Admin"));

export default function App() {
  return (
    <>
      <Toaster />
      <Suspense fallback={<div className="grid min-h-dvh place-items-center text-plum"><Spinner className="h-8 w-8" /></div>}>
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/privacy" component={Privacy} />
          <Route path="/admin" nest component={Admin} />
          <Route><Home /></Route>
        </Switch>
      </Suspense>
    </>
  );
}
