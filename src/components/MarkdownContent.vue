<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import CherryStream from 'cherry-markdown/dist/cherry-markdown.stream.esm.js'
import type { PlanHtmlPayload } from '@/types/conversation'
import 'cherry-markdown/dist/cherry-markdown.markdown.css'

const props = withDefaults(defineProps<{ source: string; isStreaming?: boolean; planHtml?: PlanHtmlPayload }>(), { isStreaming: false })
const rendererElement = ref<HTMLDivElement>()
const planFrame = ref<HTMLIFrameElement>()
let renderer: CherryStream | undefined
let planResizeObserver: ResizeObserver | undefined
let planLayoutStyle: HTMLStyleElement | undefined

onMounted(() => {
  const element = rendererElement.value
  if (!element) return
  renderer = new CherryStream({
    el: element,
    value: props.source,
    nameSpace: 'corp-trip-agent-markdown',
    locale: 'zh_CN',
    editor: { height: 'auto' },
    previewer: { enablePreviewerBubble: false },
    toolbars: { toolbar: false, toolbarRight: false, hiddenToolbar: [], bubble: false, float: false, sidebar: false },
    engine: { global: { flowSessionContext: true, flowSessionCursor: '', htmlBlackList: '*' } },
  })
})

function normalizePlanLayout(document: Document) {
  if (!planLayoutStyle || planLayoutStyle.ownerDocument !== document || !planLayoutStyle.isConnected) {
    planLayoutStyle = document.createElement('style')
    planLayoutStyle.dataset.planLayout = 'edge-to-edge'
    const styleHost = document.head ?? document.documentElement
    styleHost?.appendChild(planLayoutStyle)
  }
  planLayoutStyle.textContent = `
    html, body { margin: 0 !important; padding: 0 !important; }
    .card { width: 100% !important; max-width: none !important; margin: 0 0 20px !important; border-radius: 0 !important; }
    .card:last-child { margin-bottom: 0 !important; }
  `
  const body = document.body
  body?.style.setProperty('margin', '0', 'important')
  body?.style.setProperty('padding', '0', 'important')
  body?.style.setProperty('width', '100%', 'important')
  document.querySelectorAll<HTMLElement>('.card').forEach((card) => {
    card.style.setProperty('width', '100%', 'important')
    card.style.setProperty('max-width', 'none', 'important')
    card.style.setProperty('margin-left', '0', 'important')
    card.style.setProperty('margin-right', '0', 'important')
    card.style.setProperty('border-radius', '0', 'important')
  })
}

function resizePlanFrame() {
  const frame = planFrame.value
  const document = frame?.contentDocument
  if (!frame || !document) return
  normalizePlanLayout(document)
  const height = Math.ceil(Math.max(
    document.documentElement?.scrollHeight ?? 0,
    document.documentElement?.offsetHeight ?? 0,
    document.body?.scrollHeight ?? 0,
    document.body?.offsetHeight ?? 0,
  ))
  if (height > 0) frame.style.height = `${height}px`
}

function observePlanFrame() {
  planResizeObserver?.disconnect()
  planResizeObserver = undefined
  resizePlanFrame()
  const body = planFrame.value?.contentDocument?.body
  if (body && typeof ResizeObserver !== 'undefined') {
    planResizeObserver = new ResizeObserver(resizePlanFrame)
    planResizeObserver.observe(body)
  }
}

watch(() => props.planHtml?.html, async () => {
  await nextTick()
  observePlanFrame()
})
watch(() => props.source, (source) => renderer?.setMarkdown(source))
onBeforeUnmount(() => {
  renderer?.destroy()
  renderer = undefined
  planResizeObserver?.disconnect()
  planLayoutStyle = undefined
})
</script>

<template>
  <div class="markdown-content" :aria-busy="props.isStreaming">
    <div ref="rendererElement" class="markdown-body"></div>
    <iframe
      v-if="props.planHtml"
      ref="planFrame"
      class="markdown-plan-html"
      :srcdoc="props.planHtml.html"
      :title="props.planHtml.title"
      sandbox="allow-same-origin"
      scrolling="no"
      referrerpolicy="no-referrer"
      @load="observePlanFrame"
    ></iframe>
  </div>
</template>

<style scoped>
.markdown-content { width: 100%; min-width: 0; color: inherit; }
.markdown-content :deep(.cherry) { width: 100%; height: auto !important; min-height: 0; background: transparent; }
.markdown-content :deep(.cherry-previewer) { position: static; width: 100%; height: auto; max-height: none; padding: 0; overflow: visible; border: 0; background: transparent; }
.markdown-content :deep(.cherry-markdown) { width: 100%; min-width: 0; padding: 0; overflow-wrap: anywhere; word-break: normal; font-size: 14px; line-height: 1.8; color: inherit; background: transparent; }
.markdown-content :deep(.cherry-markdown > :first-child) { margin-top: 0; }
.markdown-content :deep(.cherry-markdown > :last-child) { margin-bottom: 0; }
.markdown-content :deep(table) { display: block; width: 100%; max-width: 100%; overflow-x: auto; }
.markdown-content :deep(th), .markdown-content :deep(td) { overflow-wrap: anywhere; }
.markdown-content :deep(pre), .markdown-content :deep(.cherry-code-block) { max-width: 100%; }
.markdown-plan-html { display: block; width: 100%; height: 1px; min-height: 1px; margin: 8px 0 0; overflow: hidden; border: 0; background: #fff; }
</style>
