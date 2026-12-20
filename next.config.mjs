/** @type {import('next').NextConfig} */
const nextConfig = {
  // Datos del callejero (scripts/generar-callejero.mjs): el nombre lleva la huella del contenido,
  // así que el navegador puede guardarlos para siempre y un banco nuevo es otro fichero.
  async headers() {
    return [{ source: "/datos/:fichero*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
};
export default nextConfig;
