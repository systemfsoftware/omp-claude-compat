{
  description = "omp-claude-compat toolchain — the formatter and runtimes the check chain shells out to";

  nixConfig = {
    extra-substituters = "https://nix.systemfsoftware.com";
    extra-trusted-public-keys = "nix-cache-1:wXA8I4DayNW9q6enUyQA/P/nT38pGSTLt374t3gsn7M=";
  };

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    comment-checker = {
      url = "github:systemfsoftware/comment-checker";
      inputs.nixpkgs.follows = "nixpkgs";
    };
    dprint.url = "github:systemfsoftware/dprint";
  };

  outputs = { self, nixpkgs, comment-checker, dprint }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      forEachSystem = fn: nixpkgs.lib.genAttrs systems (system: fn nixpkgs.legacyPackages.${system});
    in
    {
      packages = forEachSystem (pkgs:
        let
          cc = comment-checker.packages.${pkgs.system}.comment-checker;
        in { comment-checker = cc; });

      devShells = forEachSystem (pkgs: {
        default = pkgs.mkShell {
          packages = [
            dprint.packages.${pkgs.stdenv.hostPlatform.system}.default
            self.packages.${pkgs.stdenv.hostPlatform.system}.comment-checker
            pkgs.nodejs_24
            pkgs.deno
            pkgs.pnpm_12
          ];
        };
      });
    };
}
