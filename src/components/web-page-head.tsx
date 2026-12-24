const SITE_URL = 'https://svitlo.expo.app'
const previewImage: string = require('../../assets/images/icon.png')

interface WebPageHeadProps {
  path: string
  title: string
  description: string
}

/**
 * Browser title, search description and link preview of a web page. React moves
 * these tags into <head>. `expo-router/head` is not used because its tags are
 * missing from the exported HTML, and link-preview crawlers generally do not
 * run JavaScript.
 */
export function WebPageHead({ path, title, description }: WebPageHeadProps) {
  const url = `${SITE_URL}${path}`

  return (
    <>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="Svitlo" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={`${SITE_URL}${previewImage}`} />
    </>
  )
}
