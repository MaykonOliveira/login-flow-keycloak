local typedefs = require "kong.db.schema.typedefs"

return {
  name = "session-auth",
  fields = {
    { consumer = typedefs.no_consumer },
    { protocols = typedefs.protocols_http },
    {
      config = {
        type = "record",
        fields = {
          {
            auth_service_url = {
              type = "string",
              default = "http://auth-service:3000",
            },
          },
          {
            internal_secret = {
              type = "string",
              default = "change-me-in-production",
            },
          },
        },
      },
    },
  },
}
