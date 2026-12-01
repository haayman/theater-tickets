import nock from "nock";
import axiosModule, { type AxiosStatic } from "axios";

// axios 0.21 heeft CJS-typen die niet goed samengaan met nodenext
const axios = axiosModule as unknown as AxiosStatic;
// @ts-expect-error interne module van axios, zonder typen
import adapter from "axios/lib/adapters/http";
import { endpoint } from "./MockMollieClient.js";

axios.defaults.adapter = adapter;

// axios.interceptors.request.use((request) => {
//   console.log("Starting Request", JSON.stringify(request, null, 2));
//   return request;
// });

// axios.interceptors.response.use((response) => {
//   console.log("Starting response", JSON.stringify(response, null, 2));
//   return response;
// });

export const mollieNock = nock(endpoint);
