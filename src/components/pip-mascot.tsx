// Pip's visual (spec §9, docs/pip-voice.md): flat geometric, single-color,
// no gradients or shading. A calm blob, not a cartoon character. Static
// poses only; motion is a plain fade-in, no bounce.
import Svg, { Circle, Path } from "react-native-svg";
import { useColors } from "../hooks/use-colors";

export type PipPose = "greeting" | "thinking" | "celebrating" | "allClear";

/** Body outline shared by every pose: a single rounded blob. */
const BODY_PATH =
  "M50 6C74 6 92 25 92 50C92 74 74 94 50 94C26 94 8 74 8 50C8 25 26 6 50 6Z";

export function PipMascot({
  pose,
  size = 64,
}: {
  pose: PipPose;
  size?: number;
}) {
  const colors = useColors();
  const tint = colors.pip;

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel={`Pip, ${poseLabel(pose)}`}>
      <Path d={BODY_PATH} fill={tint} />
      {face(pose)}
    </Svg>
  );
}

function poseLabel(pose: PipPose): string {
  switch (pose) {
    case "greeting":
      return "waving hello";
    case "thinking":
      return "thinking";
    case "celebrating":
      return "celebrating";
    case "allClear":
      return "giving an all-clear nod";
  }
}

function face(pose: PipPose) {
  switch (pose) {
    case "greeting":
      return (
        <>
          <Circle cx="38" cy="46" r="4.5" fill="#FFFFFF" />
          <Circle cx="62" cy="46" r="4.5" fill="#FFFFFF" />
          {/* open, warm smile */}
          <Path
            d="M36 62C42 70 58 70 64 62"
            stroke="#FFFFFF"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    case "thinking":
      return (
        <>
          <Circle cx="38" cy="47" r="4" fill="#FFFFFF" />
          <Circle cx="62" cy="47" r="4" fill="#FFFFFF" />
          {/* one raised brow */}
          <Path d="M54 34C58 31 64 31 68 33" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          {/* level, considering mouth */}
          <Path d="M38 64C46 61 54 61 62 64" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none" />
        </>
      );
    case "celebrating":
      return (
        <>
          {/* closed, delighted eyes */}
          <Path d="M32 46C35 42 41 42 44 46" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none" />
          <Path d="M56 46C59 42 65 42 68 46" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none" />
          {/* big open smile */}
          <Path
            d="M34 60C40 72 60 72 66 60"
            stroke="#FFFFFF"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    case "allClear":
      return (
        <>
          <Circle cx="38" cy="46" r="4.5" fill="#FFFFFF" />
          <Circle cx="62" cy="46" r="4.5" fill="#FFFFFF" />
          <Path d="M38 63C43 67 57 67 62 63" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none" />
          {/* small checkmark, the all-clear signal */}
          <Path
            d="M40 82L47 89L61 75"
            stroke="#FFFFFF"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );
  }
}
