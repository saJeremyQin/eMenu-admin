// CloudFront Function (cloudfront-js-2.0), runs on every viewer request before the cache.
//
// The admin is a single-page app: React Router handles /dishes, /waiters,
// /waiter-register?token=... in the browser, but S3 only has index.html and the files
// under /assets. So every path that isn't a file is answered with index.html.
//
// A path is a file when its last segment has a dot (/assets/index-1a2b3c.js, /vite.svg).
// Those are served as they are, so a missing script is an error, not an HTML page.
// The query string (?token=...) is separate from the URI and reaches the app untouched.

function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var lastSegment = uri.substring(uri.lastIndexOf('/') + 1);

  if (lastSegment.indexOf('.') === -1) {
    request.uri = '/index.html';
  }

  return request;
}
