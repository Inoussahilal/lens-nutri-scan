import { afterEach, expect, mock, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

let store;
let auth;
let pathname = "/";
mock.module("@/lib/store", () => ({ useStore: () => store }));
mock.module("@/lib/auth", () => ({ useAuth: () => auth }));
mock.module("@/lib/i18n", () => ({ useLanguage: () => ({ t: (key) => key }) }));
mock.module("@/lib/useProfileSync", () => ({ useProfileSync: () => {} }));
mock.module("@tanstack/react-router", () => ({
  useRouterState: ({ select }) => select({ location: { pathname } }),
}));
mock.module("@/utils/promoCodes", () => ({ getAdminSettings: () => ({ maintenance: false }) }));
mock.module("../components/AuthScreen", () => ({ AuthScreen: () => React.createElement("div", null, "customer-login") }));
mock.module("../components/Onboarding", () => ({ Onboarding: () => React.createElement("div", null, "onboarding") }));
mock.module("../components/Paywall", () => ({ Paywall: () => React.createElement("div", null, "paywall") }));

const { AppGate } = await import("../components/AppGate");
const render = () => renderToStaticMarkup(React.createElement(AppGate, null, "app-content"));
afterEach(() => { pathname = "/"; });

test("admin opens the app before customer auth and profile loading finish", () => {
  store = { isAdmin: true, hydrated: false, profile: { onboarded: false }, isPaywalled: true };
  auth = { session: null, authReady: false };
  expect(render()).toBe("app-content");
});

test("regular visitors still see customer login once loading finishes", () => {
  store = { isAdmin: false, hydrated: true, profile: { onboarded: false }, isPaywalled: false };
  auth = { session: null, authReady: true };
  expect(render()).toContain("customer-login");
  expect(render()).not.toContain("app-content");
});

test("regular visitors cannot bypass pending authentication", () => {
  store = { isAdmin: false, hydrated: true, profile: { onboarded: true }, isPaywalled: false };
  auth = { session: null, authReady: false };
  expect(render()).not.toContain("app-content");
  expect(render()).not.toContain("customer-login");
});

test("admin password page is accessible without customer authentication", () => {
  pathname = "/admin";
  store = { isAdmin: false, hydrated: false, profile: { onboarded: false }, isPaywalled: false };
  auth = { session: null, authReady: false };
  expect(render()).toBe("app-content");
});