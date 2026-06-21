local http = require "resty.http"

local SessionAuthHandler = {
  PRIORITY = 1000,
  VERSION  = "1.0.0",
}

local function redirect_to_login(path, query)
  local redirect = path
  if query and query ~= "" then
    redirect = redirect .. "?" .. query
  end
  return kong.response.exit(302, "", {
    ["Location"] = "/auth/login?redirect=" .. ngx.escape_uri(redirect),
  })
end

function SessionAuthHandler:access(conf)
  local cookie = kong.request.get_header("Cookie") or ""

  if not cookie:find("platform_session=", 1, true) then
    return redirect_to_login(
      kong.request.get_path(),
      kong.request.get_raw_query()
    )
  end

  local httpc = http.new()
  httpc:set_timeout(5000)

  local res, err = httpc:request_uri(conf.auth_service_url .. "/auth/check", {
    method  = "GET",
    headers = {
      ["Cookie"]             = cookie,
      ["X-Renew-Session"]    = "true",
      ["X-Internal-Secret"]  = conf.internal_secret,
    },
  })

  if err or not res then
    kong.log.err("session-auth: auth service unreachable: ", err)
    return kong.response.exit(502, '{"error":"auth service unavailable"}', {
      ["Content-Type"] = "application/json",
    })
  end

  if res.status == 200 then
    return
  end

  return redirect_to_login(
    kong.request.get_path(),
    kong.request.get_raw_query()
  )
end

return SessionAuthHandler
