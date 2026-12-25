"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { useBackClosesPhone } from "~/lib/back-closes"
import { cn } from "~/lib/utils"

import { Button } from "~/components/ui/button"
import { ScrollArea } from "~/components/ui/scroll-area"
import { XIcon } from "lucide-react"
import { useTranslation } from "react-i18next"

function Dialog({
  backCloses = true,
  ...props
}: DialogPrimitive.Root.Props & {
  /** false: it keeps its own history entry (the command palette). */
  backCloses?: boolean
}) {
  useBackClosesPhone(backCloses && props.open, props)
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      // One backdrop for dialogs and drawers, also over another dialog
      forceRender
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/20 duration-100 dark:bg-black/40 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  variant = "card",
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
  /** "screen": a whole phone screen of its own (the phone search, #243) —
   * opaque page colour over the full layout viewport, no backdrop (no dim,
   * no blur), no zoom: a 100ms fade, none with reduced motion.
   * "frame": the card's surface, laid out by its caller (its own edges and
   * its own scroller: search, compare). */
  variant?: "card" | "frame" | "screen"
}) {
  const { t } = useTranslation()
  const close = showCloseButton && (
    <span
      className={cn(
        // Its middle on the title's line, its × at the text's edge
        "absolute top-[12px] right-[8px] z-20 rounded-control pointer-fine:top-[22px] pointer-fine:right-[16px]",
        // Text that scrolls goes under it
        variant === "card" && "bg-float"
      )}
    >
      <DialogPrimitive.Close
        data-slot="dialog-close"
        render={
          <Button
            variant="ghost"
            className="flex size-[48px] pointer-fine:size-[36px]"
          />
        }
      >
        <XIcon className="size-5" />
        <span className="sr-only">{t("common.close")}</span>
      </DialogPrimitive.Close>
    </span>
  )
  return (
    <DialogPortal>
      {variant !== "screen" && <DialogOverlay />}
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          variant !== "screen"
            ? "surface-float fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-32px)] max-w-[26rem] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden text-control duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
            : "fixed inset-0 z-50 bg-background text-control text-foreground duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none",
          className
        )}
        {...props}
      >
        {variant === "card" ? (
          // As tall as its content; large text on a phone scrolls inside
          <ScrollArea viewportClassName="max-h-[calc(100dvh-32px-var(--safe-top)-var(--corner-bottom))]">
            <div
              className={cn(
                "relative flex flex-col gap-6 p-[20px] sm:p-[24px]",
                // Its title stops short of the ×
                showCloseButton && "**:data-[slot=dialog-title]:pr-[40px]"
              )}
            >
              {children}
            </div>
          </ScrollArea>
        ) : (
          children
        )}
        {/* Beside the scroller, not in it: always within reach */}
        {close}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-1", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-3 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="ghost" size="touch" />}>
          {t("common.close")}
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-serif text-title font-medium text-balance",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-phone text-pretty text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
