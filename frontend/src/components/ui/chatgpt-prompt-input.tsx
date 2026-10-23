'use client'

import * as React from 'react'
import {
  Globe,
  Lightbulb,
  Mic,
  Pencil,
  Plus,
  Search,
  SendHorizontal,
  Settings2,
  Swords,
  Telescope,
  X,
} from 'lucide-react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export type PromptTool = {
  id: string
  name: string
  shortName: string
  icon: React.ComponentType<{ className?: string }>
  extra?: string
}

const DEFAULT_TOOLS: PromptTool[] = [
  { id: 'createImage', name: 'Create an image', shortName: 'Image', icon: Pencil },
  { id: 'searchWeb', name: 'Search the web', shortName: 'Search', icon: Globe },
  { id: 'writeCode', name: 'Write or code', shortName: 'Write', icon: Pencil },
  {
    id: 'deepResearch',
    name: 'Run deep research',
    shortName: 'Deep Search',
    icon: Telescope,
    extra: '5 left',
  },
  { id: 'thinkLonger', name: 'Think for longer', shortName: 'Think', icon: Lightbulb },
]

/** Practice desk tools for SalesNest landing and product surfaces. */
export const PRACTICE_DESK_TOOLS: PromptTool[] = [
  { id: 'researchListing', name: 'Research this listing', shortName: 'Research', icon: Search },
  { id: 'competitors', name: 'Check competitors', shortName: 'Compete', icon: Globe },
  { id: 'objections', name: 'Map objections', shortName: 'Objections', icon: Swords },
  { id: 'strategies', name: 'Build talk tracks', shortName: 'Strategy', icon: Lightbulb },
  { id: 'voicePractice', name: 'Practice the call', shortName: 'Practice', icon: Mic },
]

export type PromptBoxProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  tools?: PromptTool[]
  toolsLabel?: string
  compact?: boolean
}

export const PromptBox = React.forwardRef<HTMLTextAreaElement, PromptBoxProps>(
  (
    {
      className,
      tools = DEFAULT_TOOLS,
      toolsLabel = 'Tools',
      compact = false,
      placeholder = 'Message...',
      ...props
    },
    ref,
  ) => {
    const internalTextareaRef = React.useRef<HTMLTextAreaElement>(null)
    const fileInputRef = React.useRef<HTMLInputElement>(null)
    const [value, setValue] = React.useState('')
    const [imagePreview, setImagePreview] = React.useState<string | null>(null)
    const [selectedTool, setSelectedTool] = React.useState<string | null>(null)
    const [isPopoverOpen, setIsPopoverOpen] = React.useState(false)
    const [isImageDialogOpen, setIsImageDialogOpen] = React.useState(false)

    React.useImperativeHandle(ref, () => internalTextareaRef.current!, [])

    React.useLayoutEffect(() => {
      const textarea = internalTextareaRef.current
      if (!textarea) return
      textarea.style.height = 'auto'
      const max = compact ? 88 : 200
      textarea.style.height = `${Math.min(textarea.scrollHeight, max)}px`
    }, [value, compact])

    const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setValue(e.target.value)
      props.onChange?.(e)
    }

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      if (file?.type.startsWith('image/')) {
        const reader = new FileReader()
        reader.onloadend = () => setImagePreview(reader.result as string)
        reader.readAsDataURL(file)
      }
      event.target.value = ''
    }

    const handleRemoveImage = (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation()
      setImagePreview(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }

    const hasValue = value.trim().length > 0 || Boolean(imagePreview)
    const activeTool = selectedTool ? tools.find((t) => t.id === selectedTool) : null
    const ActiveToolIcon = activeTool?.icon

    return (
      <div
        className={cn(
          'flex cursor-text flex-col rounded-[28px] border border-[#dbe7f8] bg-white p-2 shadow-sm transition-colors',
          compact && 'rounded-2xl p-1.5',
          className,
        )}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          className="hidden"
          accept="image/*"
        />

        {imagePreview ? (
          <Dialog open={isImageDialogOpen} onOpenChange={setIsImageDialogOpen}>
            <div className="relative mb-1 w-fit rounded-[1rem] px-1 pt-1">
              <button type="button" className="transition-transform" onClick={() => setIsImageDialogOpen(true)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imagePreview} alt="Image preview" className="size-14 rounded-[1rem] object-cover" />
              </button>
              <button
                type="button"
                onClick={handleRemoveImage}
                className="absolute right-2 top-2 z-10 flex size-4 items-center justify-center rounded-full bg-white/80 text-slate-700"
                aria-label="Remove image"
              >
                <X className="size-3" />
              </button>
            </div>
            <DialogContent className="max-w-3xl border-none bg-transparent p-0 shadow-none">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imagePreview}
                alt="Full size preview"
                className="max-h-[90vh] w-full rounded-3xl object-contain"
              />
            </DialogContent>
          </Dialog>
        ) : null}

        <textarea
          ref={internalTextareaRef}
          rows={1}
          name={props.name ?? 'message'}
          value={value}
          onChange={handleInputChange}
          placeholder={placeholder}
          className={cn(
            'w-full resize-none border-0 bg-transparent p-3 text-sm text-slate-800 placeholder:text-slate-400 focus:ring-0 focus-visible:outline-none',
            compact ? 'min-h-9 p-2.5 text-[0.8rem]' : 'min-h-12',
          )}
          {...props}
        />

        <div className={cn('p-1 pt-0', compact && 'mt-0')}>
          <TooltipProvider delayDuration={100}>
            <div className="flex items-center gap-1.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex size-8 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100"
                  >
                    <Plus className="size-5" />
                    <span className="sr-only">Attach image</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top">Attach image</TooltipContent>
              </Tooltip>

              <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="flex h-8 items-center gap-1.5 rounded-full px-2 text-sm text-slate-700 transition-colors hover:bg-slate-100"
                      >
                        <Settings2 className="size-4" />
                        {!selectedTool ? toolsLabel : null}
                      </button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="top">Explore tools</TooltipContent>
                </Tooltip>
                <PopoverContent side="top" align="start" className="w-64 p-2">
                  <div className="flex flex-col gap-0.5">
                    {tools.map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          setSelectedTool(tool.id)
                          setIsPopoverOpen(false)
                        }}
                        className="flex w-full items-center gap-2 rounded-md p-2 text-left text-sm hover:bg-slate-100"
                      >
                        <tool.icon className="size-4" />
                        <span>{tool.name}</span>
                        {tool.extra ? (
                          <span className="ml-auto text-xs text-slate-400">{tool.extra}</span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>

              {activeTool ? (
                <>
                  <div className="h-4 w-px bg-slate-200" />
                  <button
                    type="button"
                    onClick={() => setSelectedTool(null)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-sm text-[#2294ff] transition-colors hover:bg-sky-50"
                  >
                    {ActiveToolIcon ? <ActiveToolIcon className="size-4" /> : null}
                    {activeTool.shortName}
                    <X className="size-3.5" />
                  </button>
                </>
              ) : null}

              <div className="ml-auto flex items-center gap-1.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="flex size-8 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100"
                    >
                      <Mic className="size-5" />
                      <span className="sr-only">Record voice</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Record voice</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="submit"
                      disabled={!hasValue}
                      className="flex size-8 items-center justify-center rounded-full bg-slate-900 text-white transition-colors hover:bg-slate-800 disabled:pointer-events-none disabled:bg-slate-300"
                    >
                      <SendHorizontal className="size-4" />
                      <span className="sr-only">Send message</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top">Send</TooltipContent>
                </Tooltip>
              </div>
            </div>
          </TooltipProvider>
        </div>
      </div>
    )
  },
)

PromptBox.displayName = 'PromptBox'
