import { Html, Head, Main, NextScript } from 'next/document'
import { PLAIN_BOOT } from '../lib/usePlainView'

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <meta name="theme-color" content="#F7F5EF" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {/* apply the remembered "plain view" choice before first paint */}
        <script dangerouslySetInnerHTML={{ __html: PLAIN_BOOT }} />
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
