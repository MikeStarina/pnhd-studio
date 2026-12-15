import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
// Шрифт текста — из npm-пакета: сборка не ходит в Google Fonts. Подмножества (кириллица, латиница) — по unicode-range.
import "@fontsource-variable/roboto-condensed/wght.css";
import "./globals.css";
import ReduxProvider from "@/redux/redux-provider";
import PromocodeNotice from "@/components/site/promocode-notice/promocode-notice";
import AuthInit from "@/components/shared-components/auth/auth-init";
import Script from "next/script";
import { SITE_INFO } from "@/app/constants";
import CookieNotice from "@/components/site/cookie-notice/cookie-notice";
import { ANALYTICS_OFF_KEY, ANALYTICS_QUIET_JS, METRIKA_ID } from "@/components/site/analytics";
import { STAFF_HINT_KEY } from "@/components/shared-components/auth/admin-area";
import AnalyticsGate from "@/components/site/analytics-gate";
import { SiteGoals } from "@/components/site/site-goals";
import ContactButton from "@/components/site/contact-button/contact-button";
import ChromeGate from "@/components/site/chrome-gate";
import RevealObserver from "@/components/site/reveal/reveal-observer";
import SiteHeader from "@/components/site/site-header/site-header";
import PromoBar from "@/components/site/promo-bar/promo-bar";
import { getPromoBarData } from "@/app/utils/constants";
import { promoActive } from "@/features/constructor/config/promo";
import SiteFooter from "@/components/site/site-footer/site-footer";
import { ogImageHref } from "@/components/site/links";
import AnchorLinks from "@/components/site/anchor-links/anchor-links";
import { SEASON_JS } from "@/components/site/season/season";
import SeasonInit from "@/components/site/season/season-init";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Как --color-page: строка браузера в цвет шапки
  themeColor: "#ffffff",
};

export async function generateMetadata(): Promise<Metadata> {
  return {
    // Страница без своего title иначе показывает во вкладке адрес.
    title: "Пинхэд Студия",
    // Без него относительные картинки для соцсетей на страницах без своего metadataBase получают адрес localhost.
    metadataBase: new URL(SITE_INFO.domain),
    // Страница со своим openGraph заменяет этот целиком, поэтому siteName прописан и в страницах.
    openGraph: { type: "website", siteName: SITE_INFO.name, images: ogImageHref },
    // Safari на iPhone сам делает ссылками цифры, похожие на телефон (реквизиты в подвале). Это меняет страницу до React,
    // гидратация не сходится, и React перерисовывает всё с нуля — с потерей меток на <html>. Телефоны студии и так ссылки.
    formatDetection: { telephone: false, address: false, email: false },
    verification: {
      yandex: "35381404e7bfd3a4",
      //google: "M4lIu49eO2o_XQZ5jyQ3zNkORxQftkEpEvf0E04pRFU",
    },
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const promoBar = await getPromoBarData();
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        {/* До первой отрисовки: скрытие блоков (если скрипт появления не запустился за 3 с — показывает всё) и метки сезона */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              `document.documentElement.classList.add('js-reveal');try{if(localStorage.getItem('${STAFF_HINT_KEY}')==='1')document.documentElement.setAttribute('data-staff','')}catch(e){}setTimeout(function(){if(!window.__revealReady)document.documentElement.classList.add('reveal-all')},3000);${SEASON_JS}`,
          }}
        />
      </head>
      <ReduxProvider>
        <body>
          <a className="skip-link" href="#main">Перейти к&nbsp;содержимому</a>
          <ContactButton />
          <Suspense>
            <PromocodeNotice />
          </Suspense>
          <CookieNotice />
          <SiteGoals />
          <AnalyticsGate />
          <RevealObserver />
          <SeasonInit />
          <AnchorLinks />
          <AuthInit />
          <PromoBar initiallyActive={promoActive()} setting={promoBar} />
          <ChromeGate part="header">
            <SiteHeader />
          </ChromeGate>
          <main id="main">{children}</main>
          <ChromeGate part="footer">
            {/* Год считается на сервере: в браузере в первые часы 1 января он другой, и гидрация не сошлась бы */}
            <SiteFooter year={new Date().getFullYear()} />
          </ChromeGate>
          {/* Загрузчики аналитики срабатывают один раз. На адресах кабинета они ждут: их запускает AnalyticsGate,
              когда посетитель выходит на сайт без перезагрузки, — иначе заявка осталась бы без источника. */}
          {/* Roistat и коллтрекинг UIS ставят свои cookie: после отказа в уведомлении о cookie их не загружаем, как и Метрику */}
          <Script id="roistat" strategy="lazyOnload">
            {`(function () {
          var done = false;
          var load = function () {
          if (done) return; done = true;
          var analyticsOff = false;
          try { analyticsOff = localStorage.getItem("${ANALYTICS_OFF_KEY}") === "1"; } catch (e) {}
          if (!analyticsOff) (function(w, d, s, h, id) {
    w.roistatProjectId = id; w.roistatHost = h; w.roistatPage = d.location.href; w.roistatReferrer = d.referrer;
    var p = d.location.protocol == "https:" ? "https://" : "http://";
    var u = /^.*roistat_visit=[^;]+(.*)?$/.test(d.cookie) ? "/dist/module.js" : "/api/site/1.0/"+id+"/init?referrer="+encodeURIComponent(d.location.href);
    var js = d.createElement(s); js.charset="UTF-8"; js.async = 1; js.src = p+h+u; var js2 = d.getElementsByTagName(s)[0]; js2.parentNode.insertBefore(js, js2);
})(window, document, 'script', 'cloud.roistat.com', '86cd2ab6047bc5c2f8ea632e1183ac10');
          };
          (window.__analyticsLoaders = window.__analyticsLoaders || []).push(load);
          if (!${ANALYTICS_QUIET_JS}) load();
          })();`
            }
          </Script>
          <Script async id="metrika-counter" strategy="afterInteractive">
            {`(function () {
          var done = false;
          var load = function () {
          if (done) return; done = true;
          var analyticsOff = false;
          try { analyticsOff = localStorage.getItem("${ANALYTICS_OFF_KEY}") === "1"; } catch (e) {}
          if (analyticsOff) { window.ym = window.ym || function () {}; } else {
          (function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
          m[i].l=1*new Date();
          for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
          k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
          (window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");

          ym(${METRIKA_ID}, "init", {
                referrer: document.referrer,
                url: location.href,
                clickmap:true,
                trackLinks:true,
                accurateTrackBounce:true,
                webvisor:true,
                ecommerce:"dataLayer"
          });
          }
          };
          (window.__analyticsLoaders = window.__analyticsLoaders || []).push(load);
          if (!${ANALYTICS_QUIET_JS}) load();
          })();
          window.dataLayer = window.dataLayer || [];
          `}
          </Script>
          {/* Картинка счётчика — строкой: img внутри noscript React предзагружает в head даже при включённом JS */}
          <noscript
            dangerouslySetInnerHTML={{
              __html: `<div><img src="https://mc.yandex.ru/watch/${METRIKA_ID}" style="position:absolute;left:-9999px" alt="" /></div>`,
            }}
          />
          <Script id="uiscom" strategy="lazyOnload">
            {`(function () {
          var done = false;
          var load = function () {
          if (done) return; done = true;
          var analyticsOff = false;
          try { analyticsOff = localStorage.getItem("${ANALYTICS_OFF_KEY}") === "1"; } catch (e) {}
          if (!analyticsOff) {
            var cs = document.createElement("script");
            cs.async = true;
            cs.src = "https://app.uiscom.ru/static/cs.min.js?k=79obNG5YrzIplUgKXZYSiPbK7agWm7Dk";
            document.body.appendChild(cs);
          }
          };
          (window.__analyticsLoaders = window.__analyticsLoaders || []).push(load);
          if (!${ANALYTICS_QUIET_JS}) load();
          })();`}
          </Script>
        </body>
      </ReduxProvider>
    </html>
  );
}

