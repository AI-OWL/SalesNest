import type { Config } from 'tailwindcss'

const config: Config = {
    darkMode: ['class'],
    content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/features/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
  	extend: {
  		colors: {
  			nestBg: 'hsl(var(--background))',
  			nestCard: 'hsl(var(--card))',
  			nestBorder: 'hsl(var(--border))',
  			nestAccent: '#4f46e5',
  			nestGreen: 'hsl(var(--primary))',
        /* Legacy name — maps to brand blue, not green emerald */
        emerald: {
          50: 'rgba(79, 142, 247, 0.08)',
          100: 'rgba(79, 142, 247, 0.12)',
          200: 'rgba(79, 142, 247, 0.2)',
          300: 'rgba(79, 142, 247, 0.35)',
          400: '#6fa3ff',
          500: '#4f8ef7',
          600: '#3d7de0',
          700: '#2f6bcc',
          800: '#2458a8',
          900: '#1a4585',
          950: '#123566',
        },
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))',
  				hover: 'hsl(var(--primary-hover))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))',
  				hover: 'hsl(var(--secondary-hover))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			'crm-accent': {
  				DEFAULT: 'hsl(var(--crm-accent))',
  				foreground: 'hsl(var(--crm-accent-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			success: {
  				DEFAULT: 'hsl(var(--success))',
  				foreground: 'hsl(var(--success-foreground))'
  			},
  			warning: {
  				DEFAULT: 'hsl(var(--warning))',
  				foreground: 'hsl(var(--warning-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			'border-strong': 'hsl(var(--border-strong))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			// Gamification colors
  			xp: 'hsl(var(--xp))',
  			streak: 'hsl(var(--streak))',
			mastery: 'hsl(var(--mastery))',
			positive: 'hsl(var(--positive))',
  			level: {
  				bronze: 'hsl(var(--level-bronze))',
  				silver: 'hsl(var(--level-silver))',
  				gold: 'hsl(var(--level-gold))',
  				platinum: 'hsl(var(--level-platinum))',
  				diamond: 'hsl(var(--level-diamond))'
  			},
  			// Chart colors
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			},
  			// Surface variants
  			surface: {
  				DEFAULT: 'hsl(var(--surface))',
  				alt: 'hsl(var(--surface-alt))'
  			},
  			/* Hatch learn lessons — mirrors globals.css --hatch-flow-* (single place to retheme activities) */
  			hatchFlow: {
  				accent: 'hsl(var(--hatch-flow-accent) / <alpha-value>)',
  				foreground: 'hsl(var(--hatch-flow-accent-foreground) / <alpha-value>)',
  				highlight: 'hsl(var(--hatch-flow-highlight) / <alpha-value>)',
  				hover: 'hsl(var(--hatch-flow-accent-hover) / <alpha-value>)',
  				surface: 'hsl(var(--hatch-flow-surface) / <alpha-value>)',
  				'surface-elevated': 'hsl(var(--hatch-flow-surface-elevated) / <alpha-value>)',
  				border: 'hsl(var(--hatch-flow-border) / <alpha-value>)',
  				muted: 'hsl(var(--hatch-flow-muted) / <alpha-value>)',
  				'muted-foreground': 'hsl(var(--hatch-flow-muted-foreground) / <alpha-value>)',
  			},
  			/* Training / practice route canvas (see .sn-training-canvas in globals.css) */
  			'training-canvas': 'var(--sn-canvas, hsl(var(--background)))'
  		},
  		borderRadius: {
  			'2xl': 'calc(var(--radius) + 8px)',
  			xl: 'calc(var(--radius) + 4px)',
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 4px)',
  			sm: 'calc(var(--radius) - 8px)'
  		},
  		boxShadow: {
  			'primary-cta': '0 4px 18px rgb(45 212 191 / 0.28)',
  			'nest-accent-button': '0 10px 28px -8px rgb(45 212 191 / 0.22)',
  			'hatch-flow': '0 8px 28px hsl(var(--hatch-flow-accent) / 0.22)',
  			'hatch-flow-sm': '0 4px 16px hsl(var(--hatch-flow-accent) / 0.14)',
  			'glow': '0 0 20px hsl(var(--primary) / 0.4)',
  			'glow-success': '0 0 20px hsl(var(--success) / 0.4)',
  			'glow-warning': '0 0 15px hsl(var(--warning) / 0.5)',
  			'glow-streak': '0 0 20px hsl(var(--streak) / 0.5)',
			'glow-mastery': '0 0 20px hsl(var(--mastery) / 0.5)',
			'glow-positive': '0 0 15px hsl(var(--positive) / 0.4)',
  			'soft': '0 4px 6px -1px hsl(var(--primary) / 0.08), 0 2px 4px -1px hsl(var(--primary) / 0.04)',
  			'elevated': '0 10px 15px -3px hsl(var(--primary) / 0.1), 0 4px 6px -2px hsl(var(--primary) / 0.05)',
  			'card': 'var(--shadow-card)',
  			'card-hover': 'var(--shadow-card-hover)',
  			'btn-3d': 'var(--shadow-btn-3d)',
  			'btn-3d-active': 'var(--shadow-btn-3d-active)',
  			'card-3d': 'var(--shadow-card-3d)',
  			'card-3d-active': 'var(--shadow-card-3d-active)'
  		},
  		backgroundImage: {
  			'gradient-primary': 'linear-gradient(135deg, hsl(var(--primary)) 0%, hsl(var(--secondary)) 100%)',
  			'gradient-success': 'linear-gradient(135deg, hsl(var(--success)) 0%, hsl(var(--accent)) 100%)',
  			'gradient-warm': 'linear-gradient(135deg, hsl(var(--mastery)) 0%, hsl(var(--streak)) 100%)',
  			'gradient-surface': 'linear-gradient(180deg, hsl(var(--surface)) 0%, hsl(var(--background)) 100%)',
  			'gradient-gold': 'linear-gradient(135deg, #FFD700 0%, #FFA500 100%)',
  			'gradient-diamond': 'linear-gradient(135deg, #B9F2FF 0%, #E0F7FF 50%, #B9F2FF 100%)',
  			'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))'
  		},
  		fontFamily: {
  			sans: ['var(--font-sans)', 'Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
  			display: ['var(--font-display)', 'Newsreader', 'serif'],
  			jakarta: ['var(--font-plus-jakarta)', 'Inter', 'system-ui', 'sans-serif'],
  		},
  		fontSize: {
  			'sn-xs': ['var(--text-xs)', { lineHeight: '1.4' }],
  			'sn-sm': ['var(--text-sm)', { lineHeight: '1.5' }],
  			'sn-base': ['var(--text-base)', { lineHeight: '1.5' }],
  			'sn-md': ['var(--text-md)', { lineHeight: '1.4' }],
  			'sn-lg': ['var(--text-lg)', { lineHeight: '1.3', letterSpacing: '-0.015em' }],
  			'sn-xl': ['var(--text-xl)', { lineHeight: '1.2', letterSpacing: '-0.02em' }],
  			'sn-2xl': ['var(--text-2xl)', { lineHeight: '1.1', letterSpacing: '-0.02em' }],
  		},
		animation: {
			'float': 'float 20s linear infinite',
			'pulse-glow': 'pulse-glow 2s ease-in-out infinite',
			'bounce-in': 'bounce-in 0.5s ease-out',
			'slide-up': 'slide-up 0.3s ease-out',
			'scale-in': 'scale-in 0.2s ease-out',
			'streak-flame': 'streak-flame 1s ease-in-out infinite',
			'xp-fill': 'xp-fill 1s ease-out forwards',
			'level-up': 'level-up 0.6s ease-out',
			'confetti-fall': 'confetti-fall 3s ease-out forwards',
			'shimmer': 'shimmer 3s infinite',
			'waveform-1': 'waveform-1 1.2s ease-in-out infinite',
			'waveform-2': 'waveform-2 1.0s ease-in-out infinite',
			'waveform-3': 'waveform-3 0.8s ease-in-out infinite',
			'waveform-4': 'waveform-4 1.1s ease-in-out infinite',
			'waveform-5': 'waveform-5 0.9s ease-in-out infinite',
			'speaking-ring': 'speaking-ring 2.5s ease-in-out infinite',
			'shake': 'shake 0.4s ease-in-out',
			marquee: 'marquee var(--duration, 40s) linear infinite',
			'marquee-vertical': 'marquee-vertical var(--duration, 40s) linear infinite',
			'accordion-down': 'accordion-down 0.2s ease-out',
			'accordion-up': 'accordion-up 0.2s ease-out',
		},
		keyframes: {
			'accordion-down': {
				from: { height: '0' },
				to: { height: 'var(--radix-accordion-content-height)' },
			},
			'accordion-up': {
				from: { height: 'var(--radix-accordion-content-height)' },
				to: { height: '0' },
			},
			marquee: {
				from: { transform: 'translateX(0)' },
				to: { transform: 'translateX(calc(-100% - var(--gap, 1rem)))' },
			},
			'marquee-vertical': {
				from: { transform: 'translateY(0)' },
				to: { transform: 'translateY(calc(-100% - var(--gap, 1rem)))' },
			},
			'shake': {
				'0%, 100%': { transform: 'translateX(0)' },
				'20%': { transform: 'translateX(-6px)' },
				'40%': { transform: 'translateX(6px)' },
				'60%': { transform: 'translateX(-4px)' },
				'80%': { transform: 'translateX(4px)' }
			},
			'pulse-glow': {
				'0%, 100%': { boxShadow: '0 0 20px hsl(var(--primary) / 0.4)' },
				'50%': { boxShadow: '0 0 30px hsl(var(--primary) / 0.6)' }
			},
			'bounce-in': {
				'0%': { transform: 'scale(0.3)', opacity: '0' },
				'50%': { transform: 'scale(1.05)' },
				'70%': { transform: 'scale(0.9)' },
				'100%': { transform: 'scale(1)', opacity: '1' }
			},
			'shimmer': {
				'0%': { transform: 'translateX(-100%)' },
				'100%': { transform: 'translateX(100%)' }
			},
  			'slide-up': {
  				'0%': { transform: 'translateY(10px)', opacity: '0' },
  				'100%': { transform: 'translateY(0)', opacity: '1' }
  			},
  			'scale-in': {
  				'0%': { transform: 'scale(0.9)', opacity: '0' },
  				'100%': { transform: 'scale(1)', opacity: '1' }
  			},
  			'streak-flame': {
  				'0%, 100%': { transform: 'scale(1) rotate(-2deg)' },
  				'50%': { transform: 'scale(1.1) rotate(2deg)' }
  			},
  			'xp-fill': {
  				'0%': { width: '0%' },
  				'100%': { width: 'var(--xp-progress)' }
  			},
  			'level-up': {
  				'0%': { transform: 'scale(1)' },
  				'50%': { transform: 'scale(1.2)' },
  				'100%': { transform: 'scale(1)' }
  			},
  			'confetti-fall': {
  				'0%': { transform: 'translateY(-100%) rotate(0deg)', opacity: '1' },
  				'100%': { transform: 'translateY(100vh) rotate(720deg)', opacity: '0' }
  			},
			'float': {
				'0%, 100%': { transform: 'translateY(0) translateX(0)', opacity: '0' },
				'10%': { opacity: '0.3' },
				'90%': { opacity: '0.3' },
				'100%': { transform: 'translateY(-100vh) translateX(20px)', opacity: '0' }
			},
			'waveform-1': {
				'0%, 100%': { height: '4px' },
				'50%': { height: '20px' }
			},
			'waveform-2': {
				'0%, 100%': { height: '8px' },
				'50%': { height: '24px' }
			},
			'waveform-3': {
				'0%, 100%': { height: '12px' },
				'50%': { height: '20px' }
			},
			'waveform-4': {
				'0%, 100%': { height: '6px' },
				'50%': { height: '22px' }
			},
			'waveform-5': {
				'0%, 100%': { height: '10px' },
				'50%': { height: '16px' }
			},
			'speaking-ring': {
				'0%, 100%': { opacity: '0.15', transform: 'scale(1)' },
				'50%': { opacity: '0.3', transform: 'scale(1.03)' }
			}
  		}
  	}
  },
  plugins: [require("tailwindcss-animate"), require("@tailwindcss/typography")],
}
export default config
