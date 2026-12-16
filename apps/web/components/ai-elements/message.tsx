"use client";

import type { UIMessage } from "ai";
import type { ComponentProps, HTMLAttributes } from "react";
import { memo, useEffect, useMemo, useReducer } from "react";
import { type PluginConfig, Streamdown } from "streamdown";
import { cx } from "@/utils/cx";

export type MessageProps = HTMLAttributes<HTMLDivElement> & {
  from: UIMessage["role"];
};

export const Message = ({ className, from, ...props }: MessageProps) => (
  <div
    className={cx(
      "group flex w-full max-w-[95%] flex-col gap-2",
      from === "user" ? "is-user ms-auto justify-end" : "is-assistant",
      className,
    )}
    {...props}
  />
);

export type MessageContentProps = HTMLAttributes<HTMLDivElement>;

export const MessageContent = ({ children, className, ...props }: MessageContentProps) => (
  <div
    className={cx(
      "flex w-fit min-w-0 max-w-full flex-col gap-2 overflow-hidden text-body-regular",
      "group-[.is-user]:ms-auto group-[.is-user]:rounded-2xl group-[.is-user]:rounded-br-md group-[.is-user]:bg-badge-new-background group-[.is-user]:px-3.5 group-[.is-user]:py-2 group-[.is-user]:text-text-primary",
      // Streamdown links default to text-primary, which matches the user bubble background.
      "group-[.is-user]:[&_[data-streamdown=link]]:text-current",
      "group-[.is-assistant]:w-full group-[.is-assistant]:text-text-primary",
      "group-data-[optimistic=true]:opacity-70",
      className,
    )}
    {...props}
  >
    {children}
  </div>
);

export type MessageResponseProps = ComponentProps<typeof Streamdown>;

type PluginName = "cjk" | "code" | "math" | "mermaid";

/**
 * Streamdown's plugins are heavy (shiki, katex, mermaid), so each loads only once a message needs it.
 * Plain prose renders with none of them.
 */
const pluginLoaders: { [K in PluginName]: () => Promise<NonNullable<PluginConfig[K]>> } = {
  cjk: () => import("@streamdown/cjk").then((m) => m.cjk),
  code: () => import("@streamdown/code").then((m) => m.code),
  math: () => import("@streamdown/math").then((m) => m.math),
  mermaid: () => import("@streamdown/mermaid").then((m) => m.mermaid),
};

const loadedPlugins: PluginConfig = {};
const pendingPlugins = new Map<PluginName, Promise<void>>();

function loadPlugin(name: PluginName): Promise<void> {
  let pending = pendingPlugins.get(name);
  if (!pending) {
    pending = pluginLoaders[name]().then(
      (plugin) => {
        Object.assign(loadedPlugins, { [name]: plugin });
      },
      () => {
        // Leave the message as plain Markdown; a later message may retry.
        pendingPlugins.delete(name);
      },
    );
    pendingPlugins.set(name, pending);
  }
  return pending;
}

// Hiragana, katakana, CJK ideographs, Hangul and half-width katakana.
const CJK = /[぀-ヿ㐀-䶿一-鿿가-힯豈-﫿ｦ-ﾟ]/;

function pluginsFor(text: string): PluginName[] {
  const names: PluginName[] = [];
  if (/```|~~~/.test(text)) names.push("code");
  if (/^\s*(?:```|~~~)\s*mermaid/m.test(text)) names.push("mermaid");
  if (/\$\$|\\\(|\\\[/.test(text)) names.push("math");
  if (CJK.test(text)) names.push("cjk");
  return names;
}

function useStreamdownPlugins(text: string): PluginConfig | undefined {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const needed = pluginsFor(text);
  const missingKey = needed.filter((name) => !loadedPlugins[name]).join(",");
  const readyKey = needed.filter((name) => loadedPlugins[name]).join(",");

  useEffect(() => {
    if (!missingKey) return;
    let active = true;
    void Promise.all((missingKey.split(",") as PluginName[]).map(loadPlugin)).then(() => {
      if (active) rerender();
    });
    return () => {
      active = false;
    };
  }, [missingKey]);

  return useMemo(() => {
    if (!readyKey) return undefined;
    const config: PluginConfig = {};
    for (const name of readyKey.split(",") as PluginName[]) Object.assign(config, { [name]: loadedPlugins[name] });
    return config;
  }, [readyKey]);
}

export const MessageResponse = memo(
  ({ className, children, plugins, ...props }: MessageResponseProps) => {
    const lazyPlugins = useStreamdownPlugins(typeof children === "string" ? children : "");
    return (
      <Streamdown
        className={cx("size-full [&>*:first-child]:mt-0 [&>*:last-child]:mb-0", className)}
        plugins={plugins ?? lazyPlugins}
        {...props}
      >
        {children}
      </Streamdown>
    );
  },
  (prevProps, nextProps) =>
    prevProps.children === nextProps.children && nextProps.isAnimating === prevProps.isAnimating,
);

MessageResponse.displayName = "MessageResponse";
