// @remotion/zod-types: values with a meaning in the Studio. Here they are only what they hold.
import {z} from 'zod';
export const zColor = () => z.string(), zTextarea = () => z.string(), zMatrix = () => z.array(z.number());
