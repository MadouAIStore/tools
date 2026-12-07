import { defineSecureHeadersConfig } from '@hazejs/core'
export default defineSecureHeadersConfig({ contentSecurityPolicy: false, strictTransportSecurity: 'max-age=31536000; includeSubDomains' })
