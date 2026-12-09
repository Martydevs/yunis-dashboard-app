---
name: setup-nuxt-minimal
description: Create or configure minimal Nuxt projects using Bun, Vue Composition API, Nuxt routing, Spanish-language UI, Tailwind CSS, one daisyUI theme, Nuxt Fonts, client-only Lucide icons, Vitest, Nuxt Test Utils, and Playwright with Chromium. Use when the user asks to scaffold or configure a minimal Nuxt project or starter template.
---

# Set up a minimal Nuxt project

Create a working, minimal Nuxt application tailored to the user's project idea.
Explicit user and project instructions take precedence over these defaults.

## Project decisions

1. Identify the project name, destination, and product idea from the request
   and workspace. Ask only for information necessary to proceed.
2. Recommend one or two font families based on the project's audience,
   personality, and accessibility. Briefly explain the recommendation.
   Use a sensible default if the user has no preference.
3. Select or create exactly one daisyUI theme suited to the project. Use a
   built-in theme for a generic starter unless a custom identity is requested.
   Do not add a second theme or a theme switcher unless requested.
4. Inspect the destination before scaffolding. Do not overwrite existing files
   without explicit authorization. Adapt the workflow when configuring an
   existing project.

## Stack defaults

- Use the latest stable Nuxt version compatible with the environment.
- Use Bun as the package manager and preserve its lockfile.
- Use Vue Composition API with `<script setup>`; prefer TypeScript.
- Keep Nuxt's built-in file-based routing and create a minimal home page.
- Use Spanish for user-facing starter content and set the document language
  to `es`. Do not add an internationalization module unless requested.
- Use Tailwind CSS and daisyUI with exactly one active theme.
- Use the official `@nuxt/fonts` module for fonts.
- Use the official `@nuxt/icon` module with Lucide as the default collection.
  Load and render icons client-side.
- Use Vitest, Nuxt Test Utils, Vue Test Utils, Happy DOM, and Playwright
  with Chromium for testing.
- Include only a small, useful starter UI. Do not add extra component
  libraries, authentication, databases, or application features unless
  requested.

## Implementation

Before implementing, verify current official documentation for Nuxt,
Tailwind CSS, daisyUI, Nuxt Fonts, Nuxt Icon, Nuxt Test Utils, Vitest, and
Playwright. Adapt commands and configuration to the installed versions.

### 1. Scaffold the application

1. Scaffold a minimal Nuxt application using Bun and the current official
   Nuxt command.
2. Respect the directory structure used by the selected Nuxt version.
3. Set `app.head.htmlAttrs.lang` to `es`.
4. Create a minimal home page with concise Spanish content.

### 2. Configure styling and the theme

1. Install Tailwind CSS using its current official Nuxt integration.
2. Install daisyUI and configure exactly one active theme.
3. Import the main CSS file through the Nuxt configuration.

For daisyUI v5, an example using one built-in theme is:

```css
@import "tailwindcss";

@plugin "daisyui" {
  themes: light --default;
}
```

Replace `light` with the selected theme. For a custom theme, disable built-in
themes and declare exactly one custom default theme using the installed
daisyUI version's documented syntax.

### 3. Configure fonts

1. Install and register the official `@nuxt/fonts` module.
2. Recommend fonts appropriate to the project idea.
3. Define the chosen font through CSS and let Nuxt Fonts resolve it.
4. Include appropriate generic fallback fonts and confirm that the selected
   font supports Spanish characters.
5. Avoid separate Fontsource packages or duplicate font-loading approaches
   unless the user requests them.

### 4. Configure icons

1. Install and register `@nuxt/icon`.
2. Install `@iconify-json/lucide`.
3. Bundle the icons needed by the application and disable runtime icon
   fetching. For versions supporting the following configuration:

```ts
icon: {
  provider: 'none',
  clientBundle: {
    scan: true,
    icons: [],
  },
},
```

4. Use literal icon names such as `lucide:calendar` where possible.
5. Explicitly list dynamically selected icons in `clientBundle.icons`;
   static scanning cannot reliably discover names assembled at runtime.
6. Render icon components inside `<ClientOnly>` so icon rendering happens
   on the client. Explain that icons appear after hydration.
7. Hide decorative icons from assistive technology. Give icon-only controls
   an accessible label.
8. Keep SSR enabled unless the user requests otherwise. Client-only icon
   rendering does not require making the entire application an SPA.

### 5. Configure testing

Install these development dependencies:

```bash
bun add -d vitest @nuxt/test-utils @vue/test-utils happy-dom @playwright/test
```

Add other packages only when required by the current documentation or the
project's actual testing needs.

Install Playwright's Chromium browser:

```bash
bunx playwright install chromium
```

If the installation fails, report the failure and provide the retry command.
On Linux, follow current Playwright guidance for any missing system
dependencies.

Configure unit, component, Nuxt integration, and end-to-end testing:

1. Configure Vitest using current Nuxt Test Utils guidance.
2. Use Happy DOM for DOM-dependent tests and Vue Test Utils for components.
3. Configure a Nuxt test environment for tests needing Nuxt context,
   auto-imports, plugins, or Nuxt components.
4. Keep plain unit tests and Nuxt-dependent tests appropriately isolated.
   Do not mix Nuxt runtime and Nuxt E2E helpers in the same test file.
5. Keep Playwright E2E tests in a separate directory and ensure Vitest does
   not collect them.
6. Configure Playwright to use Chromium and start or reuse the local Nuxt
   application through its web-server configuration.
7. Add package scripts for:
   - Running unit and component tests once.
   - Running Vitest in watch mode.
   - Running Playwright end-to-end tests.
8. Add a small, meaningful starter test for a real component or home page.
   Add a Playwright smoke test that opens the home route and verifies its
   main visible content.

## Validate and report

- Install dependencies with Bun and run the project build.
- Run the configured unit/component and Playwright tests.
- Run type checking if it is already configured and available.
- Verify the home route, theme, font, Spanish document language, and at
  least one Lucide icon. If browser verification is available, check the
  icon after hydration.
- Report the selected font and theme, how to start the app, and how to run
  each test suite.
- Report any installation, build, browser, or testing limitation clearly.
  Never claim a check passed when it did not run.
