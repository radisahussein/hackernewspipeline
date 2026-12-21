/** @type {import('next').NextConfig} */
export default {
  output: "export",
  // The build reads the database through a native module; keep it out of the bundler.
  serverExternalPackages: ["@duckdb/node-api", "@duckdb/node-bindings"],
};
