import React from "react";
import ReactDOMClient from "react-dom/client";
import "./styles.css";

const bootWindow = window;

function reportBootError(label, error) {
  const detail = error instanceof Error ? error.stack || error.message : String(error);
  bootWindow.__showBootError?.(label, detail);
  console.error(label, error);
}

async function mount() {
  bootWindow.__pseBootStage = "main-start";
  const rootElement = document.getElementById("root");
  if (!rootElement) {
    throw new Error("#root element が見つかりません");
  }

  bootWindow.__pseBootStage = "route-import";
  const routeModule = await import("./routeApp");
  const RouteApp = routeModule.default ?? routeModule.RouteApp;
  if (!RouteApp) {
    throw new Error("RouteApp export が見つかりません");
  }

  bootWindow.__pseBootStage = "react-render";
  ReactDOMClient.createRoot(rootElement).render(
    React.createElement(
      React.StrictMode,
      null,
      React.createElement(RouteApp)
    )
  );
}

mount()
  .then(() => {
    bootWindow.__pseBootStage = "mounted";
  })
  .catch((error) => {
    bootWindow.__pseBootStage = "failed";
    reportBootError("Application boot error", error);
  });
