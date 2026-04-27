'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'

export interface HeroSectionProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode
  animatedTexts: string[]
  subtitle: string
  infoBadgeText: string
  ctaButtonText: string
  socialProofText: string
  avatars: {
    src: string
    alt: string
    fallback: string
  }[]
}

const HeroSection = React.forwardRef<HTMLDivElement, HeroSectionProps>(
  (
    { className, title, animatedTexts, subtitle, infoBadgeText, ctaButtonText, socialProofText, avatars, ...props },
    ref,
  ) => {
    const [textIndex, setTextIndex] = React.useState(0)
    const [displayText, setDisplayText] = React.useState('')
    const [isDeleting, setIsDeleting] = React.useState(false)

    React.useEffect(() => {
      if (!animatedTexts.length) return
      const fullText = animatedTexts[textIndex] ?? ''
      const doneTyping = !isDeleting && displayText === fullText
      const doneDeleting = isDeleting && displayText === ''

      if (doneTyping) {
        const pauseTimeout = window.setTimeout(() => setIsDeleting(true), 1300)
        return () => window.clearTimeout(pauseTimeout)
      }

      if (doneDeleting) {
        setIsDeleting(false)
        setTextIndex((prev) => (prev + 1) % animatedTexts.length)
        return
      }

      const typingSpeed = isDeleting ? 52 : 88
      const stepTimeout = window.setTimeout(() => {
        setDisplayText((prev) =>
          isDeleting ? prev.substring(0, prev.length - 1) : fullText.substring(0, prev.length + 1),
        )
      }, typingSpeed)

      return () => window.clearTimeout(stepTimeout)
    }, [displayText, isDeleting, textIndex, animatedTexts])

    return (
      <section
        className={cn(
          'mx-auto flex w-full max-w-[min(100%,120rem)] flex-col items-center justify-center px-5 py-10 text-center md:px-8 md:py-14 lg:py-16',
          className,
        )}
        ref={ref}
        {...props}
      >
        <div className="max-w-[min(100%,126rem)]">
          <h1 className="text-balance text-[clamp(6.5rem,15vw,14.8rem)] font-bold leading-[0.89] tracking-tight text-[#F2F2F7]">
            {title}
            <span className="relative mx-auto mt-2 block w-fit">
              <span className="inline-block min-h-[2.05em] leading-[0.92] text-[#4F8EF7]">
                {displayText}
                <span className="animate-pulse">|</span>
              </span>
            </span>
          </h1>

          <p className="mx-auto mt-2 max-w-lg text-[clamp(0.88rem,1.05vw,1rem)] leading-[1.35] text-[#8E8E9A]">
            {subtitle}
          </p>
        </div>

        <div className="mt-10 flex flex-col items-center gap-5 md:mt-12">
          <div className="inline-flex items-center rounded-lg border border-white/[0.11] bg-[#1C1C1F] px-3.5 py-1 text-xs font-medium text-[#8E8E9A] md:text-sm">
            {infoBadgeText}
          </div>

          <Button
            size="lg"
            className="rounded-xl bg-[#4F8EF7] px-9 py-5 text-base font-semibold text-[#FFFFFF] shadow-[0_10px_28px_rgba(79,142,247,0.28)] transition-transform hover:bg-[#3D7DE0] md:px-11 md:py-6 md:text-lg [animation:hero-cta-float_2.8s_ease-in-out_infinite]"
          >
            {ctaButtonText}
          </Button>

          <div className="mt-2 flex items-center justify-center">
            <div className="flex -space-x-3">
              {avatars.map((avatar) => (
                <Avatar key={avatar.alt} className="border-2 border-[#141416]">
                  <AvatarImage src={avatar.src} alt={avatar.alt} />
                  <AvatarFallback>{avatar.fallback}</AvatarFallback>
                </Avatar>
              ))}
            </div>
            <p className="ml-4 text-xs font-medium text-[#8E8E9A] md:text-sm">{socialProofText}</p>
          </div>
        </div>

        <style>{`
          @keyframes hero-cta-float {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-3px); }
          }
        `}</style>
      </section>
    )
  },
)

HeroSection.displayName = 'HeroSection'

export { HeroSection }
