import { ADDRESS } from '../names.js';

export default {
  fetch(request) {
    const { pathname, search } = new URL(request.url);
    // Put together as text: a path such as //example.com must not become another website.
    return new Response(null, { status: 301, headers: { Location: ADDRESS + pathname + search } });
  },
};
