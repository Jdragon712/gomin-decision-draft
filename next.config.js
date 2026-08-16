/** @type {import('next').NextConfig} */
const pages = process.env.GITHUB_PAGES === "1";

const nextConfig = {
  reactStrictMode: true,
  ...(pages
    ? {
        output: "export",
        basePath: "/gomin-decision-draft",
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {}),
};

module.exports = nextConfig;
