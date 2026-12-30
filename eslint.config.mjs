import nextConfig from "eslint-config-next";

/** @type {import('eslint').Linter.Config[]} */
const eslintConfig = [
  ...nextConfig,
  {
    rules: {
      // eslint-plugin-react-hooks v7 (bundled by eslint-config-next) ships an
      // experimental React-Compiler-oriented rule that flags any function
      // call inside a useEffect body that *could* eventually call setState —
      // including the standard "fetch data on mount" pattern
      // (`useEffect(() => { load(); }, [load])`) used throughout this app.
      // That pattern is safe and doesn't cause the cascading-render issue
      // the rule is meant to catch; it's just too aggressive to distinguish
      // a one-shot mount fetch from an actual anti-pattern. Downgraded to a
      // warning instead of silencing it entirely, so it's still visible if
      // someone wants to investigate a specific effect.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
];

export default eslintConfig;
