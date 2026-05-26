import { useEffect } from "react";
import { App } from "./App";
import { EditorApp } from "../editor/EditorApp";

export function RouteApp() {
  useEffect(() => {
    const windowWithBootReady = window as Window & {
      __markBootReady?: () => void;
    };

    windowWithBootReady.__markBootReady?.();
  }, []);

  if (window.location.pathname.startsWith("/editor")) {
    return <EditorApp />;
  }

  return <App />;
}
