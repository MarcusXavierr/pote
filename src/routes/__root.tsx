import nunitoLatin from "@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url"
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router"
import { getLocale } from "../paraglide/runtime.js"
import { DeletedLunchboxesProvider } from "../ui/lunchboxes/DeletedLunchboxes"
import { NewLunchboxProvider } from "../ui/lunchboxes/NewLunchbox"
import { PotProvider } from "../ui/pot/PotProvider"
import { SiteFooter } from "../ui/SiteFooter"
import { SiteHeader } from "../ui/SiteHeader"
import appCss from "../ui/styles/app.css?url"
import { ToastProvider } from "../ui/Toast"
import { useIsUnknownUrl } from "../ui/useIsUnknownUrl"

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        // In the browsers that know it, the keyboard of a phone makes the page shorter instead of covering the
        // button at the bottom of a dialog.
        content: "width=device-width, initial-scale=1, interactive-widget=resizes-content",
      },
      { name: "theme-color", content: "#fbfaf4" },
      { title: "Pote" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        href: nunitoLatin,
        crossOrigin: "anonymous",
      },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  component: RootDocument,
})

function RootDocument() {
  // 404.html is served on any URL, and the router cannot hydrate a page built for another URL.
  // It is only text and links, so it never starts the app.
  const isUnknownUrl = useIsUnknownUrl()

  return (
    <html lang={getLocale()}>
      <head>
        <HeadContent />
      </head>
      <body>
        <ToastProvider>
          <DeletedLunchboxesProvider>
            <PotProvider>
              <NewLunchboxProvider>
                <div className="mx-auto flex max-w-[1140px] flex-col gap-8 px-4 pt-4 pb-18 sm:px-6 sm:pt-7">
                  <SiteHeader />
                  <main>
                    <Outlet />
                  </main>
                  <SiteFooter />
                </div>
              </NewLunchboxProvider>
            </PotProvider>
          </DeletedLunchboxesProvider>
        </ToastProvider>
        {isUnknownUrl ? null : <Scripts />}
      </body>
    </html>
  )
}
