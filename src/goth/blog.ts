import yaml from "js-yaml";
import { getImage, type ImageMetadata } from "astro:assets";
import yamlText from "./blog.yaml?raw";

interface BlogData {
  username: string;
  bio: string;
  avatar: string;
  stressTest?: number;
  posts: RawPost[];
}

const data = yaml.load(yamlText) as BlogData;

export type ImageSource = string | ImageMetadata;

export interface Post {
  date: string;
  text: string;
  images: ImageSource[];
  tags?: string[];
  /** Index of this post's first picture in the global gallery */
  start: number;
}

export const profile = {
  username: data.username,
  bio: data.bio,
  avatar: data.avatar,
};

const imageFiles = import.meta.glob<ImageMetadata>("../images/*", {
  eager: true,
  import: "default",
});

const markdownFiles = import.meta.glob<string>("./posts/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
});

const shapes: Record<string, string> = {
  moon: '<circle cx="200" cy="150" r="80" fill="#d8d2d6"/><circle cx="235" cy="125" r="75" fill="#14060c"/>',
  cross: '<path d="M185 50h30v60h55v30h-55v120h-30V140h-55v-30h55z" fill="#a3163a"/>',
  rose: '<path d="M200 160v110" stroke="#56606a" stroke-width="6"/><circle cx="200" cy="120" r="60" fill="#6e0c26"/><path d="M165 120q35-55 70 0q-35 40-55 0q20-25 35 0" fill="none" stroke="#000" stroke-width="7"/>',
};

/** Resolves demo images and local files in src/images. */
export function resolveImage(s: string): ImageSource {
  if (String(s).startsWith("demo:")) {
    return "data:image/svg+xml," +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice"><rect width="400" height="300" fill="#14060c"/>' +
        (shapes[s.slice(5)] || shapes.moon) +
        "</svg>",
      );
  }

  const fileName = s.replace(/^\/?(?:src\/)?(?:images\/)?/, "");
  return imageFiles[`../images/${fileName}`] ?? s;
}

/** Backwards-compatible helper for demo SVG and plain URLs. */
export function imageSrc(s: string): string {
  if (s.startsWith("demo:")) {
    return resolveImage(s) as string;
  }
  return s;
}

type RawPost = {
  date: string;
  text?: string;
  file?: string;
  markdown?: string;
  images?: string[];
  tags?: string[];
};

function resolvePostText(post: RawPost): string {
  const file = post.file ?? post.markdown;
  if (!file) return post.text ?? "";

  const normalized = file.replace(/^\/?(?:src\/goth\/posts\/)?/, "");
  const key = `./posts/${normalized}`;
  return markdownFiles[key] ?? `# Markdown file not found\n\nCould not load \`${file}\`.`;
}

/** Posts newest first, with stress-test posts and gallery offsets. */
export function getPosts(): Post[] {
  const raw: RawPost[] = [...((data.posts as RawPost[]) || [])];
  const oldest = Math.min(Date.now(), ...raw.map((p) => Date.parse(p.date)));
  const demos = ["demo:moon", "demo:cross", "demo:rose"];

  for (let i = 1; i <= (data.stressTest || 0); i++) {
    raw.push({
      date: new Date(oldest - i * 36e5 * 7).toISOString(),
      text: "Old whisper #" + i,
      images: i % 3 ? [] : [demos[(i / 3) % 3]],
    });
  }

  raw.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  let start = 0;
  return raw.map((p) => {
    const images = (p.images ?? []).map(resolveImage);
    const post: Post = {
      date: p.date,
      text: resolvePostText(p),
      tags: p.tags,
      images,
      start,
    };
    start += images.length;
    return post;
  });
}

export async function getGallerySources(posts: Post[]): Promise<string[]> {
  return Promise.all(
    posts.flatMap((post) =>
      post.images.map(async (source) => {
        if (typeof source === "string") return source;
        return (await getImage({
          src: source,
          width: 1600,
          format: "webp",
        })).src;
      }),
    ),
  );
}
