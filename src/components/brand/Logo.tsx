import Image from "next/image";

const LOGOS = {
  circular: { src: "/brand/logo-circular.png", width: 640, height: 680, sizes: "144px" },
  horizontal: {
    src: "/brand/logo-horizontal.png",
    width: 640,
    height: 589,
    sizes: "(min-width: 640px) 240px, 208px",
  },
} as const;

interface LogoProps {
  variant: keyof typeof LOGOS;
  className?: string;
  priority?: boolean;
}

// El texto del logo es marrón: en modo oscuro se apoya sobre una chapa durazno para no perderse.
export function Logo({ variant, className = "", priority }: LogoProps) {
  const { src, width, height, sizes } = LOGOS[variant];
  return (
    <span className="inline-block dark:rounded-2xl dark:bg-peach dark:p-1.5">
      <Image
        src={src}
        width={width}
        height={height}
        sizes={sizes}
        alt="Ondulados, sabor que enrrolla tus antojos"
        priority={priority}
        className={`h-auto ${className}`}
      />
    </span>
  );
}
