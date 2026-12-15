import data from "../goth/blog.json";

export interface Post {
  date: string;
  text: string;
  images: string[];
  tags?: string[];
  /** Index of this post's first picture in the global gallery */
  start: number;
}

export const profile = {
  username: data.username,
  bio: data.bio,
  avatar: data.avatar,
};

const shapes: Record<string, string> = {
  moon: '<circle cx="200" cy="150" r="80" fill="#d8d2d6"/><circle cx="235" cy="125" r="75" fill="#14060c"/>',
  cross: '<path d="M185 50h30v60h55v30h-55v120h-30V140h-55v-30h55z" fill="#a3163a"/>',
  rose: '<path d="M200 160v110" stroke="#56606a" stroke-width="6"/><circle cx="200" cy="120" r="60" fill="#6e0c26"/><path d="M165 120q35-55 70 0q-35 40-55 0q20-25 35 0" fill="none" stroke="#000" stroke-width="7"/>',
};

/** Resolves "demo:xyz" to an inline SVG; everything else is used as is. */
export function imageSrc(s: string): string {
  if (!String(s).startsWith("demo:")) return s;
  return (
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice"><rect width="400" height="300" fill="#14060c"/>' +
        (shapes[s.slice(5)] || shapes.moon) +
        "</svg>"
    )
  );
}

type RawPost = { date: string; text: string; images?: string[]; tags?: string[] };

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
    const images = (p.images ?? []).map(imageSrc);
    const post: Post = { ...p, images, start };
    start += images.length;
    return post;
  });
}
