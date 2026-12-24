// CloudFront calls this by name.
// oxlint-disable-next-line no-unused-vars
function handler(event) {
  var request = event.request;

  if (request.uri.endsWith("/")) {
    request.uri += "index.html";
  } else if (!request.uri.includes(".")) {
    request.uri += "/index.html";
  }

  return request;
}
