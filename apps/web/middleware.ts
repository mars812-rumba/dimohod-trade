import { NextRequest, NextResponse } from "next/server";

const adminCookie = "dimohod_admin_session";
const apiBaseUrl = process.env.API_BASE_URL || "http://localhost:8000";

function productReference(pathname: string) {
  const segment = pathname.split("/").filter(Boolean).at(-1);
  if (!segment) return null;
  const match = segment.match(/^(.*)-d(\d+)(?:-(\d+))?$/);
  return match
    ? { slug: match[1], diameter: `${match[2]}:${match[3] ?? ""}` }
    : { slug: segment, diameter: null };
}

async function productExists(request: NextRequest) {
  const reference = productReference(request.nextUrl.pathname);
  if (!reference) return true;
  const url = new URL(
    `/api/v1/products/resolve/${encodeURIComponent(reference.slug)}`,
    apiBaseUrl,
  );
  if (reference.diameter) url.searchParams.set("diameter", reference.diameter);
  const sku = request.nextUrl.searchParams.get("sku");
  if (sku) url.searchParams.set("sku", sku);
  try {
    const response = await fetch(url, { cache: "no-store" });
    return response.status !== 404 && response.status !== 422;
  } catch {
    // Do not hide the catalog during a transient internal API failure. The
    // page itself will render its normal error handling and monitoring signal.
    return true;
  }
}

export async function middleware(request: NextRequest) {
  // Legacy home search no longer changes this page. Keep q intact everywhere
  // else: the public API and admin screens still use it for real searches.
  if (request.nextUrl.pathname === "/") {
    if ((request.method === "GET" || request.method === "HEAD") && request.nextUrl.searchParams.has("q")) {
      const url = request.nextUrl.clone();
      url.searchParams.delete("q");
      return NextResponse.redirect(url, { status: 301 });
    }
    return NextResponse.next();
  }
  if (request.nextUrl.pathname.endsWith("/komplekty")) return NextResponse.next();
  if (request.nextUrl.pathname.includes("/komplekty/")) {
    const slug = request.nextUrl.pathname.split("/").filter(Boolean).at(-1) ?? "";
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/ready-kits/${encodeURIComponent(slug)}`, { cache: "no-store" });
      if (response.status === 404 || response.status === 422) {
        const url = request.nextUrl.clone();
        url.pathname = `${request.nextUrl.basePath}/_not-found`; url.search = "";
        return NextResponse.rewrite(url, { status: 404 });
      }
    } catch { /* A transient API outage is handled by the page error boundary. */ }
    return NextResponse.next();
  }
  if (request.nextUrl.pathname.includes("/product/")) {
    if (await productExists(request)) return NextResponse.next();
    const notFoundUrl = request.nextUrl.clone();
    notFoundUrl.pathname = `${request.nextUrl.basePath}/_not-found`;
    notFoundUrl.search = "";
    return NextResponse.rewrite(notFoundUrl, { status: 404 });
  }

  if (request.cookies.has(adminCookie)) return NextResponse.next();
  const loginUrl = new URL("/admin/login", process.env.NEXT_PUBLIC_APP_URL || request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/",
    "/admin",
    "/admin/catalog/:path*",
    "/admin/customers/:path*",
    "/admin/ready-kits/:path*",
    "/product/:path*",
    "/komplekty/:path*",
  ],
};
