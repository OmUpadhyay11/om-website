import { mkdir, readFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("../", import.meta.url));
const publicDir = join(root, "public");
const source = await readFile(
  join(root, "src/app/components/WorldTravelMap.tsx"),
  "utf8",
);
const paths = [...new Set(
  [...source.matchAll(/["'](\/[^"'\r\n]+\.(?:jpe?g|heic|png|webp|avif))["']/gi)]
    .map((match) => match[1]),
)];
const variants = {
  thumbnail: { width: 480, height: 640, quality: 72 },
  large: { width: 1440, height: 1440, quality: 82 },
};

if (paths.length === 0) throw new Error("No travel photos found.");

let originalBytes = 0;
const variantBytes = { thumbnail: 0, large: 0 };
for (let index = 0; index < paths.length; index += 3) {
  await Promise.all(paths.slice(index, index + 3).map(async (path) => {
    const input = join(publicDir, path.slice(1));
    originalBytes += (await stat(input)).size;

    for (const [size, { width, height, quality }] of Object.entries(variants)) {
      const output = join(publicDir, "travel-photos", size, `${path.slice(1)}.webp`);
      await mkdir(dirname(output), { recursive: true });
      const result = await sharp(input)
        .autoOrient()
        .resize({ width, height, fit: "inside", withoutEnlargement: true })
        .webp({ quality })
        .toFile(output);
      variantBytes[size] += result.size;
    }
  }));
}

const megabytes = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;
console.log(`Generated ${paths.length} travel photos in both sizes.`);
console.log(
  `Originals: ${megabytes(originalBytes)}; thumbnails: ${megabytes(variantBytes.thumbnail)}; ` +
  `large: ${megabytes(variantBytes.large)}.`,
);
