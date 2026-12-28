import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Control",
    short_name: "Control",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    theme_color: "#4f46e5",
    background_color: "#ffffff",
    icons: [192, 512].map(size => ({
      src: "/control-" + size + ".png",
      sizes: size + "x" + size,
      type: "image/png",
    })),
  };
}
