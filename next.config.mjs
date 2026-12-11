import createMDX from "@next/mdx";

const withMDX = createMDX({
  options: {
    remarkPlugins: ["remark-gfm"],
    rehypePlugins: ["rehype-slug"],
  },
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  async redirects() {
    return ["index", "artifacts", "demo", "results", "benchmark", "dataset"].map((page) => ({
      source: `/${page}.html`,
      destination: page === "index" ? "/" : `/${page}`,
      permanent: true,
    }));
  },
};

export default withMDX(nextConfig);
