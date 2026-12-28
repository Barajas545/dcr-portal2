/* The names for a list (people.js listBook), for the modules a page fetches only later: the money tabs of a project page,
   Home's cards.

   A page that was open when a new version was published still holds the people.js it began with, and a module fetched
   from then on is given that one. One without listBook (before v13) made the whole module fail - "does not provide an
   export named 'listBook'" - and Expenses and Payments stayed shut until the page was loaded again. So the module is
   taken as a whole here, and its older function serves. */

import * as people from "./people.js";

export function listBook() { return (people.listBook || people.nameBook)(); }
