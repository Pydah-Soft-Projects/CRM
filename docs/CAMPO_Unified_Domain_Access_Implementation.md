# CAMPO -- Unified Domain Access Through CRM

## Centralized Access to Independent Applications Using Nginx Reverse Proxy

**Document type:** Technical Implementation Guide\
**Implementation approach:** Proof of Concept (POC), followed by phased
rollout\
**Architecture:** CRM acts as the central entry point; each application
remains deployed on its own EC2 instance.

------------------------------------------------------------------------

## 1. Objective

The objective is to allow users to access the applications they are
authorized to use through the CRM domain, without needing to navigate to
a separate domain for each application.

### Current access model

Each application is accessed through its own domain:

  ------------------------------------------------------------------------------------
  Application             Current access URL                   Hosting
  ----------------------- ------------------------------------ -----------------------
  CRM                     `https://crm.campo.co.in`            CRM EC2

  Application 1           `https://application1.campo.co.in`   Application 1 EC2

  Application 2           `https://application2.campo.co.in`   Application 2 EC2
  ------------------------------------------------------------------------------------

### Proposed access model

Users will access the applications through paths under the CRM domain:

  Application     Proposed access URL
  --------------- -----------------------------------------
  CRM             `https://crm.campo.co.in`
  Application 1   `https://crm.campo.co.in/application1/`
  Application 2   `https://crm.campo.co.in/application2/`

For example, when a user selects Application 1 from the CRM dashboard,
the browser navigates to:

`https://crm.campo.co.in/application1/`

The application is still hosted on its own EC2 instance. The CRM EC2
instance forwards the request to the relevant application EC2 instance
through Nginx.

> **Important:** This approach does not combine the applications into
> one server or embed them in an iframe. It uses Nginx reverse proxy
> routing to provide a unified URL structure.

------------------------------------------------------------------------

## 2. Proposed Architecture

### 2.1 High-level architecture

``` text
                         User's Browser
                               |
                               |
                    https://crm.campo.co.in
                               |
                               v
                    +----------------------+
                    |       CRM EC2        |
                    |                      |
                    |   Nginx Reverse      |
                    |       Proxy          |
                    +----------------------+
                         |            |
             /application1/      /application2/
                         |            |
             Private Network     Private Network
                         |            |
                         v            v
                +---------------+  +---------------+
                | Application 1 |  | Application 2 |
                |     EC2       |  |     EC2       |
                |               |  |               |
                | Nginx         |  | Nginx         |
                | Frontend      |  | Frontend      |
                | Backend       |  | Backend       |
                +---------------+  +---------------+
```

### 2.2 Responsibilities of each server

  -----------------------------------------------------------------------
  Server                              Responsibility
  ----------------------------------- -----------------------------------
  CRM EC2                             Hosts the CRM application and acts
                                      as the central reverse proxy for
                                      other applications.

  Application EC2                     Hosts that application's frontend
                                      and backend services. It accepts
                                      proxied requests from the CRM EC2.

  Browser                             Displays the application and
                                      continues to show the CRM domain in
                                      the address bar.
  -----------------------------------------------------------------------

### 2.3 Request flow

1.  The user logs in to the CRM.
2.  The CRM dashboard displays the applications available to that user.
3.  The user selects an application.
4.  The CRM frontend navigates the browser to the application's path
    under the CRM domain.
5.  CRM Nginx receives the request and identifies the path prefix.
6.  CRM Nginx forwards the request to the corresponding application EC2
    instance over the private network.
7.  The application EC2 Nginx serves the frontend or forwards API
    requests to the application's existing backend.
8.  The response returns through the CRM Nginx proxy to the browser.

------------------------------------------------------------------------

# Part A -- Configuration on the CRM EC2 Instance

## 3. CRM Frontend Changes

The CRM dashboard should navigate to the application path under the CRM
domain instead of redirecting users to the application's existing
independent domain.

### Current redirect

``` javascript
window.location.href = "https://application1.campo.co.in";
```

### Proposed redirect

``` javascript
window.location.href = "/application1/";
```

Use the appropriate path for each application.

### Important considerations

-   Keep the application path consistent with the Nginx configuration.
-   Include the trailing slash where the application is configured to
    use it.
-   The CRM should show only the applications the logged-in user is
    authorized to access.
-   Do not treat hiding an application link in the frontend as the only
    access-control mechanism. The application backend must continue to
    validate user permissions.

------------------------------------------------------------------------

## 4. CRM Nginx Configuration

CRM Nginx will continue serving the CRM application from `/` and will
forward requests with specific application path prefixes to the
corresponding application EC2 instances.

### 4.1 Identify private IP addresses

Before configuring Nginx, identify the private IP address of each
application EC2 instance.

Example values below are placeholders:

  Server              Example private IP
  ------------------- --------------------
  CRM EC2             `10.0.1.10`
  Application 1 EC2   `10.0.1.20`
  Application 2 EC2   `10.0.1.30`

Use the actual private IP addresses from the AWS environment.

### 4.2 Example Nginx configuration

Add the application routes inside the existing CRM HTTPS `server` block.
Preserve the existing CRM configuration and its current frontend/API
routes.

``` nginx
server {
    listen 443 ssl;
    server_name crm.campo.co.in;

    # Keep the existing CRM SSL configuration here.

    # Existing CRM frontend
    location / {
        # Keep the current CRM frontend configuration.
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Application 1
    location /application1/ {
        proxy_pass http://10.0.1.20:8080/;

        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Application 2
    location /application2/ {
        proxy_pass http://10.0.1.30:8080/;

        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
```

**Configuration notes:**

-   Replace the example private IP addresses with the actual application
    EC2 private IPs.
-   `8080` is an example internal Nginx listener port. It can be changed
    to another suitable port.
-   The trailing slash in `proxy_pass http://10.0.1.20:8080/;` means
    Nginx removes the matching `/application1/` prefix before forwarding
    the request.
-   For example, `/application1/assets/app.js` is forwarded to the
    application EC2 as `/assets/app.js`.
-   Keep the existing CRM `location /` and API configuration intact.
    Merge the new locations carefully into the current server block
    rather than replacing the complete configuration.
-   If an application needs WebSockets, configure the required `Upgrade`
    and `Connection` headers for that route.

------------------------------------------------------------------------

## 5. Network and Security Configuration

The CRM EC2 instance must be able to communicate with the application
EC2 instances over the private network.

### 5.1 AWS Security Group configuration

On each application EC2 instance:

1.  Identify the security group attached to the instance.
2.  Add an inbound rule for the internal Nginx listener port (for
    example, TCP `8080`).
3.  Set the source to the CRM EC2 security group.
4.  Do not expose this internal listener port to the public internet.

Example:

  Setting   Value
  --------- --------------------------------------
  Type      Custom TCP
  Port      `8080`
  Source    CRM EC2 security group
  Purpose   Allow reverse-proxy traffic from CRM

The CRM EC2 security group must allow outbound traffic to the
application EC2 instances on the configured internal listener port.

### 5.2 Network checks

From the CRM EC2 instance, verify that the application EC2 internal
listener is reachable:

``` bash
curl -I http://10.0.1.20:8080/
```

Replace the IP and port with the actual values.

If the request fails, check:

-   Whether both EC2 instances can communicate over their VPC network.
-   Whether the application EC2 Nginx listener is running.
-   Whether the security group permits traffic from the CRM EC2 security
    group.
-   Whether the operating-system firewall permits the listener port.
-   Whether the private IP and port are correct.

------------------------------------------------------------------------

## 6. Validate and Reload CRM Nginx

After adding the proxy routes, test the Nginx configuration before
reloading it.

``` bash
sudo nginx -t
```

If the test succeeds:

``` bash
sudo systemctl reload nginx
```

Then test the application path from a browser:

``` text
https://crm.campo.co.in/application1/
```

Do not proceed to the next application until the first application works
correctly through the CRM domain.

------------------------------------------------------------------------

# Part B -- Configuration on Each Application EC2 Instance

## 7. Application Frontend Changes

Each application must support being served from a subpath instead of
assuming that it is hosted at the root `/` of a domain.

For example, Application 1 will be accessed through:

``` text
https://crm.campo.co.in/application1/
```

The frontend must generate its static asset URLs and frontend routes
using the `/application1/` base path.

### 7.1 Vite configuration

For a Vite-based React application, configure the base path in
`vite.config.js` or `vite.config.ts`.

``` javascript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/application1/",
});
```

Build the frontend again after changing the base path:

``` bash
npm run build
```

The generated asset references should now include the application base
path.

### 7.2 React Router configuration

If the application uses React Router, configure its basename.

``` jsx
import { BrowserRouter } from "react-router-dom";

function App() {
  return (
    <BrowserRouter basename="/application1">
      {/* Application routes */}
    </BrowserRouter>
  );
}

export default App;
```

This allows routes such as `/dashboard` to work under
`/application1/dashboard`.

### 7.3 Frontend API URL

The browser should send API requests through the same CRM domain and
application path.

Example:

``` javascript
const API_BASE_URL = "/application1/api";
```

Example API request:

``` javascript
fetch(`${API_BASE_URL}/students`);
```

CRM Nginx removes the `/application1/` prefix when forwarding the
request. Therefore, the application EC2 Nginx receives:

``` text
/api/students
```

It can then forward that request to the existing backend.

**Important:** Review all API calls in the application. If API URLs are
hardcoded to the old application domain or use an incorrect root path,
update them or provide a compatible configuration.

------------------------------------------------------------------------

## 8. Application EC2 Nginx Configuration

Each application EC2 instance should have an internal Nginx listener
that accepts requests forwarded by CRM Nginx.

The existing public domain configuration can remain in place during the
POC. Add a separate internal listener rather than replacing the existing
server block.

### 8.1 Example internal Nginx server block

The following is an example for Application 1:

``` nginx
server {
    listen 8080;
    server_name _;

    root /var/www/application1/dist;
    index index.html;

    # Frontend routes and static assets
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Backend API
    location /api/ {
        proxy_pass http://127.0.0.1:5000/api/;

        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;

        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
```

**Replace the example values:**

-   `/var/www/application1/dist` with the actual frontend build
    directory.
-   `5000` with the application's actual backend port.
-   The API `proxy_pass` target with the correct backend API path.

The example assumes the backend already exposes its routes under
`/api/`. Confirm the existing route structure before using this
configuration. Avoid accidentally adding or removing an `/api` prefix.

### 8.2 Why use a separate internal listener?

The application may already have an Nginx server block for its public
domain, such as:

``` text
https://application1.campo.co.in
```

For the POC, retain that configuration and add the internal listener on
a separate port:

``` text
Existing public domain
        |
        v
Existing Nginx configuration

CRM reverse proxy
        |
        v
Internal Nginx listener :8080
```

This allows the existing access method to remain available while the new
CRM-based route is tested.

------------------------------------------------------------------------

## 9. Backend Considerations

The backend can continue running under its existing process manager and
port. However, review the following areas before enabling the new access
path.

### 9.1 API routing

-   Confirm that API requests reach the backend with the expected path.
-   Check whether the backend expects `/api/...` or another route
    prefix.
-   Verify API calls from the browser through the CRM domain.

### 9.2 CORS

Because the browser sees the CRM domain for both CRM and the proxied
application, the browser-origin behavior changes.

-   Review existing CORS rules.
-   Ensure the CRM origin is allowed where cross-origin requests are
    still used.
-   Prefer relative API URLs through the same domain where appropriate.
-   Do not use permissive wildcard CORS as a substitute for proper
    access control.

### 9.3 Authentication and cookies

-   Confirm that login, logout, token refresh, and session validation
    work through the new path.
-   Review cookie `Path`, `Domain`, `Secure`, and `SameSite` attributes.
-   Cookies scoped to the old application domain may not work on the CRM
    domain.
-   If cookies are used, set their path and security attributes
    intentionally for the new access model.
-   Continue validating authentication and authorization in the
    application backend.

### 9.4 Other items to verify

  -----------------------------------------------------------------------
  Area                                What to check
  ----------------------------------- -----------------------------------
  File uploads                        Upload requests reach the backend
                                      and Nginx body-size limits are
                                      sufficient.

  File downloads                      Download URLs use the correct
                                      application path.

  Static assets                       CSS, JavaScript, fonts and images
                                      load without 404 errors.

  Nested routes                       Refreshing a nested frontend route
                                      loads the React application
                                      correctly.

  WebSockets                          Upgrade and connection headers are
                                      configured if the application uses
                                      WebSockets.

  Redirects                           Backend redirects do not send users
                                      back to the old public domain
                                      unexpectedly.

  External callbacks                  OAuth, payment gateway and other
                                      callback URLs are updated if
                                      required.

  Generated links                     Emails, SMS messages and
                                      downloadable links use the intended
                                      URL.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 10. Deploy and Validate the Application EC2 Configuration

After updating the frontend and Nginx configuration:

1.  Build the frontend with the correct base path.
2.  Deploy the new frontend build to the configured directory.
3.  Add or update the internal Nginx server block.
4.  Confirm that the backend is running on its existing port.
5.  Test the Nginx configuration.

``` bash
sudo nginx -t
```

6.  Reload Nginx if the configuration test succeeds.

``` bash
sudo systemctl reload nginx
```

7.  Test the application directly from the application EC2 instance.

``` bash
curl -I http://127.0.0.1:8080/
```

8.  Test the same application through the CRM EC2 instance.

``` bash
curl -I https://crm.campo.co.in/application1/
```

9.  Open the URL in a browser and test login, navigation, API requests
    and other key workflows.

------------------------------------------------------------------------

# Part C -- Proof of Concept (POC)

## 11. Recommended POC Scope

Do not modify all application servers at once. First validate the
architecture using only:

-   The existing CRM EC2 instance.
-   One independent application EC2 instance, referred to as Application
    1.

### POC implementation sequence

  -----------------------------------------------------------------------
  Step                    Server                  Task
  ----------------------- ----------------------- -----------------------
  1                       Application 1 EC2       Identify the frontend
                                                  build directory and
                                                  backend port.

  2                       Application 1 EC2       Configure the frontend
                                                  base path as
                                                  `/application1/`.

  3                       Application 1 EC2       Add an internal Nginx
                                                  listener, for example
                                                  on port `8080`.

  4                       Application 1 EC2       Restrict the internal
                                                  listener to traffic
                                                  from the CRM EC2
                                                  security group.

  5                       CRM EC2                 Add the
                                                  `/application1/`
                                                  reverse proxy route.

  6                       CRM frontend            Change the Application
                                                  1 dashboard link to
                                                  `/application1/`.

  7                       Both servers            Test frontend, API,
                                                  authentication and
                                                  application workflows.
  -----------------------------------------------------------------------

### POC acceptance checklist

The POC is successful only when all of the following work:

-   [ ] CRM continues to load normally at `https://crm.campo.co.in`.
-   [ ] Selecting Application 1 opens
    `https://crm.campo.co.in/application1/`.
-   [ ] The browser address bar continues to show the CRM domain.
-   [ ] Frontend JavaScript, CSS, images and fonts load correctly.
-   [ ] Direct navigation to a nested application route works.
-   [ ] Refreshing a nested route does not return a 404 error.
-   [ ] API requests reach the correct backend.
-   [ ] Login, logout and session handling work correctly.
-   [ ] File uploads and downloads work, if supported.
-   [ ] The existing public application URL continues to work during the
    POC, if it is being retained.
-   [ ] The internal application listener is not publicly accessible.
-   [ ] Application logs show no unexpected routing or authorization
    errors.

After the POC is successful, repeat the pattern for the remaining
applications, using a unique path and the correct private IP and
internal port for each one.

------------------------------------------------------------------------

# Part D -- Important Architecture and Operational Notes

## 12. Application Path and Build Consistency

Each application must use a consistent path in all three places:

1.  CRM dashboard navigation.
2.  CRM Nginx location.
3.  Application frontend base path and router basename.

Example:

  Configuration                                         Value
  ----------------------------------------------------- ---------------------
  CRM dashboard path                                    `/application1/`
  CRM Nginx location                                    `/application1/`
  Vite `base`                                           `/application1/`
  React Router `basename`                               `/application1`
  Browser API base URL                                  `/application1/api`
  Application EC2 API path after proxy prefix removal   `/api/`

If these values do not match, the application may load partially, fail
to load assets, or return errors when users navigate between pages.

## 13. Multi-Client Considerations

If the same application is used by multiple clients, define the URL and
routing strategy before rolling out the architecture.

For example:

``` text
https://crm.campo.co.in/client-a/application1/
https://crm.campo.co.in/client-b/application1/
```

This is a possible future URL structure, not a configuration that should
be introduced without testing.

A multi-client deployment must account for:

-   Client-specific application paths.
-   Correct frontend asset paths.
-   Tenant/client identification in requests.
-   Backend authorization and data isolation.
-   Client-specific authentication and session behavior.
-   Deployment and configuration management.

Do not assume that changing the CRM Nginx route alone provides tenant
isolation. Each backend must enforce the correct client context and
access permissions.

## 14. Authentication and SSO

Using one domain for CRM and the other applications does not
automatically create Single Sign-On (SSO).

Each application must still validate the user's identity and
permissions. If the goal is to let users sign in once and move between
applications without logging in again, implement a defined shared
authentication approach.

Possible approaches include:

-   A central identity/authentication service.
-   Short-lived, securely signed tokens issued by a trusted
    authentication service.
-   A shared session mechanism with carefully configured cookie scope
    and security.

The approach should be designed and tested separately. Do not rely only
on frontend redirects or a client identifier passed in the URL to
establish a user's identity.

## 15. Monitoring and Troubleshooting

During rollout, monitor both the CRM EC2 and the application EC2
instances.

  -----------------------------------------------------------------------
  Symptom                             Areas to investigate
  ----------------------------------- -----------------------------------
  502 Bad Gateway                     Private IP, internal listener,
                                      security group and application
                                      Nginx status.

  404 Not Found                       Path-prefix handling, frontend base
                                      path, API path and `try_files`
                                      configuration.

  Blank page                          Browser console, missing
                                      JavaScript/CSS assets and incorrect
                                      Vite base path.

  API errors                          API prefix, backend port, backend
                                      logs and request headers.

  Login/session failure               Cookie attributes, token handling,
                                      redirects and backend
                                      authentication.

  Slow requests or timeouts           Nginx timeout settings, backend
                                      response time and network
                                      connectivity.

  WebSocket failure                   WebSocket upgrade headers and proxy
                                      configuration.
  -----------------------------------------------------------------------

Useful commands:

``` bash
# Validate Nginx configuration
sudo nginx -t

# Check Nginx service
sudo systemctl status nginx

# Reload Nginx
sudo systemctl reload nginx

# Check application backend processes
pm2 status

# Check backend logs
pm2 logs
```

------------------------------------------------------------------------

## 16. Expected Outcome

After successful implementation:

-   Users access CRM and the selected applications through the CRM
    domain.
-   Each application remains independently hosted on its own EC2
    instance.
-   CRM Nginx routes application requests to the appropriate EC2
    instance through the private network.
-   Existing backend processes and databases can remain independently
    managed.
-   The application-specific public domains can be retained during the
    transition and reviewed for later changes.
-   The architecture can be extended to additional applications after
    the POC is validated.

### Final URL structure

``` text
CRM
https://crm.campo.co.in/

Application 1
https://crm.campo.co.in/application1/

Application 2
https://crm.campo.co.in/application2/

Application 3
https://crm.campo.co.in/application3/
```

**Recommended next step:** Complete the POC with CRM and one application
EC2 instance. Validate frontend routing, API communication,
authentication and network security before applying the same
configuration pattern to the remaining applications.
