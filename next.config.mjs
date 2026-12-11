/** @type {import('next').NextConfig} */
// FRAME_ANCESTORS: desde dónde se puede embeber el panel (por defecto, el Chatwoot de STIER)
const ancestors = process.env.FRAME_ANCESTORS || "'self' https://chat.stiersuplementos.ar";
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  async headers() {
    return [{ source: "/:path*", headers: [{ key: "Content-Security-Policy", value: `frame-ancestors ${ancestors}` }] }];
  },
};
export default nextConfig;
