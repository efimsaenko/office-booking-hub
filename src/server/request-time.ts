import "server-only";
import { cache } from "react";

/** Единый момент для статусов, расписания и навигации в пределах одного запроса. */
export const requestTime = cache(() => Date.now());
