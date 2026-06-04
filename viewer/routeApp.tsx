import React from "react";
import { App } from "./App";
import { EditorApp } from "../editor/EditorApp";

export function RouteApp() {
  React.useEffect(() => {
    const windowWithBootReady = window as Window & {
      __markBootReady?: () => void;
    };

    windowWithBootReady.__markBootReady?.();
  }, []);

  if (window.location.pathname.startsWith("/editor")) {
    return React.createElement(EditorApp);
  }

  return React.createElement(App);
}

export default RouteApp;
