import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Пинхэд Студия",
    short_name: "Пинхэд",
    description: "Печать на одежде в Санкт-Петербурге: конструктор принтов, футболки, худи, свитшоты",
    start_url: "/",
    display: "browser",
    // Как --color-page: фон страницы и шапки
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any" },
      { src: "/apple-icon.png", type: "image/png", sizes: "180x180" },
    ],
  };
}
