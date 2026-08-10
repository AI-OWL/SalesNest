# course-video-remotion

React / Remotion compositions that render Hatch module scene JSON into MP4.

**Rule:** components only consume structured JSON from the API pipeline —
they never invent lesson content.

```bash
npm install
npm run studio          # preview default demo props
npx remotion render CourseModuleVideo out/demo.mp4 --props=./example-props.json
```

Scene kinds: `title` · `bullets` · `diagram` · `quote` · `comparison` · `key_stat` · `recap`
