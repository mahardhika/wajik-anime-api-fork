const appConfig: IAppConfig = {
  /**
   * server port
   *
   * The port can be named from the outside, so a second copy of the
   * api can stand next to the first one without asking for a
   * different build.
   */
  PORT: Number.parseInt(String(process.env.PORT ?? "3001"), 10) || 3001,

  /**
   * ngilangin properti sourceUrl di response
   *
   * jika true:
   *  {
   *    {...props}
   *    sourceUrl: "..."
   *  }
   *
   * jika false:
   *  {
   *    {...props}
   *  }
   */
  sourceUrl: true,
};

export default appConfig;
