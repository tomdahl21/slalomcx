# Media

People add their own images and video to their panels. This is core content, not an attachment feature, so the pipeline is built as a first-class part of the product. Interactions that use media are in [INTERACTION.md](INTERACTION.md). Data types are in [ARCHITECTURE.md](ARCHITECTURE.md).

## What people can add

| Kind | Accepted | Notes |
|---|---|---|
| Images | JPEG, PNG, WebP, AVIF, HEIC, GIF | HEIC is converted. Animated GIFs are converted to looping video |
| Vector | SVG | Sanitized on upload (no scripts, no external references) |
| Video | MP4, MOV, WebM | Up to 4K accepted, delivered at 1080p or lower |
| Embeds | YouTube, Vimeo, Loom | Allowlist only. Loaded after a click, so no third-party cookies fire on page load |
| Audio | MP3, M4A, WAV | Short clips, phase 3 |

Not supported for now: 3D models, Lottie, PDF, arbitrary iframes.

## Default limits

These are starting values. Confirm against Slalom IT policy and storage cost before launch (PRD open questions).

| Limit | Value |
|---|---|
| Image file size | 25 MB |
| Image dimensions | 8000 px on the longest edge |
| Video file size | 500 MB |
| Video length | 5 minutes |
| Media items per work | 12 |
| Media items per panel | 40 |
| Storage per person | 3 GB |

Uploads that exceed a limit say exactly what's too large and by how much. They don't just fail.

## Pipeline

```
Upload (direct to storage, resumable)
  → Virus scan
  → Inspect (ffprobe / sharp: type, dimensions, duration, codec)
  → Strip metadata (EXIF location, camera, author)
  → Process
      Images: widths 480 / 960 / 1600 / 2400
              AVIF + WebP + JPEG fallback
              blur placeholder and dominant colors
              focal point (author sets it, or center)
      Video:  H.264 + AAC MP4 at 1080 / 720 / 480
              poster frame (author picks one, or auto)
              scrub rendition: 720p, keyframe every frame or two, no audio
              contact sheet: 24 evenly spaced stills
              audio loudness normalized
              optional 3 second silent loop preview
  → Store, record Media row (status: processing → ready, or failed with a reason)
  → Tell the owner when it's ready
```

- **Where processing runs is an open decision.** Lovable Cloud gives us storage and database functions, and I haven't found a confirmed place to run ffmpeg. The plan assumes there isn't one.
- **Images:** resized in the browser before upload to 480, 960, 1600 and 2400 on the longest edge, WebP where the browser can encode it and JPEG where it can't. Re-encoding strips EXIF. The untouched original isn't uploaded, because it would carry location data, so the largest rendition stands in for it (ARCHITECTURE.md decisions log).
- **Built so far (December 2026):** image upload straight to the private bucket with progress on the image and in the side panel, a local preview while it uploads, "Try again" after a failure, and signed links made when an image is shown. Once an upload is finished its files can't change. Not yet: resumable uploads, video, paste, the camera roll, cropping, and deleting files when media is removed.
- **Video, first approach:** browser-side. The poster and contact sheet frames come from a video element drawn to a canvas. Duration, dimensions and size are read before upload. The author supplies an H.264 MP4 at 1080p or lower. A scrub rendition is attempted in the browser (WebCodecs or ffmpeg.wasm) for short clips. If that's too slow or unreliable on real laptops, Scrub falls back to standard playback for longer videos. This needs a spike in Phase 2.
- **Video, if the browser isn't good enough:** an external transcoding step that reads from storage and writes renditions back, either a managed video service or a small container. Anything third party needs Slalom approval.
- The steps in the pipeline above are the target. Which ones run in the browser, which in a service, and which we skip (virus scanning, for example) is decided in Phase 2.
- Originals are kept so renditions can be regenerated when we improve the pipeline.
- Re-processing is a script, not a manual job.

## Delivery

- Lovable Cloud storage. Buckets are private by default and files are served through signed links that expire after an hour, so the app asks for fresh links. Public buckets are blocked by default and an admin has to allow them. Whether a CDN sits in front, and how caching behaves, needs checking.
- Range requests supported so video starts fast and seeking works.
- Progressive MP4 to start. HLS adaptive streaming only if bandwidth data says we need it.
- `internal` media is served through short-lived signed URLs, and only to signed-in Slalom users. Anonymous requests get a 404, never a placeholder that reveals it exists.

## Playback rules

- Audio never autoplays.
- Muted loops only start when their panel is the active one. They pause when off screen, when the tab is hidden, under reduced motion, and under data-saver.
- Posters first. Video loads after the panel settles.
- At most two videos decoding at once.
- Every video has visible, keyboard operable controls.
- Videos with speech need captions or a transcript before publishing. Images need alt text, or an explicit "decorative" flag.
- Flashing content is a risk (WCAG 2.3.1). Add a flag in review for anything with rapid flashing, and automate detection later if it comes up.

## Authoring

What it should feel like to add media in edit mode:

- **Drop anywhere.** Drag a file onto the panel. A block appears right away with a blur placeholder and a progress ring, and the person can keep working while it uploads and processes.
- **Paste** from the clipboard, and **camera roll** on mobile.
- **Resumable uploads.** A dropped connection continues rather than restarts.
- **Pick a treatment** from a live preview. The preview uses the real renderer, not a mockup.
- **Image tools.** Set the focal point (treatments use it to decide where to look). Add alt text. Crop.
- **Video tools.** Trim in and out. Pick the poster frame. Mute or keep audio. Add captions by upload or typing.
- **Lens needs two assets.** The picker asks for the second one and checks aspect ratio.
- **Replace without losing the work.** Swapping an asset keeps the treatment and placement.
- **Plain language for problems.** "This video is 11 minutes. The limit is 5. Trim it here?" with the trimmer one click away.

## Confidentiality and consent

- Media inherits its confidentiality status from the work it belongs to. A person can't publish a public block that contains an internal asset.
- Client screens, logos, and unreleased products need the same review as the work itself.
- People in photos and videos need to have agreed. The upload dialog says so in one line, and the curator checks on review.
- A takedown removes every rendition and invalidates cached URLs. Deleted media is purged after 30 days.
- Watermarking for internal-only media is an option if Marketing or Legal asks for it.

## Data

```ts
type Media = {
  id: string;
  ownerId: string;
  kind: "image" | "video" | "audio";
  status: "uploading" | "processing" | "ready" | "failed";
  failureReason?: string;
  originalKey: string;
  renditions: { label: string; url: string; width?: number; height?: number; mime: string; bytes: number }[];
  poster?: string;
  scrubUrl?: string;
  frames?: string[];                 // contact sheet stills
  durationSec?: number;
  focal?: { x: number; y: number };  // 0 to 1
  blurDataUrl?: string;
  dominantColors?: string[];
  alt?: string;
  decorative?: boolean;
  captions?: { lang: string; url: string }[];
  confidentiality: "public" | "anonymized" | "internal";
  bytes: number;
  createdAt: string;
};
```

## Phases

- **0b, Interaction Lab:** local files only. A hand-made set of sample renditions so interactions can be built before the pipeline exists.
- **1, The Floor:** render images and video from seed media, playback rules in place.
- **2, Make it yours:** upload, client-side image processing, browser-side video poster and frames, authoring UI. The video processing path is decided here.
- **4, Real environment:** storage settings (upload limit, public bucket allowance), signed links for internal media, quotas, external transcoding if chosen, virus scanning if available.

## Open questions

1. Where does Slalom want large media stored, who pays for storage and bandwidth, and is there an approved CDN?
2. Are third-party embeds (YouTube, Vimeo, Loom) allowed from a Slalom domain?
3. Are 500 MB and 3 GB the right limits?
4. Who reviews media for client confidentiality, and how fast do they need to turn it around?
5. Do we need to retain originals, or only renditions?
6. Does Lovable Cloud storage support resumable uploads, and is there any virus scanning?
7. Can the browser-side video approach hold up for 500 MB files on a normal work laptop?
