return {
  "nvim-neo-tree/neo-tree.nvim",
  opts = function(_, opts)
    opts.open_files_do_not_replace_types = opts.open_files_do_not_replace_types or {}
    table.insert(opts.open_files_do_not_replace_types, "spectre_panel")
    opts.filesystem = opts.filesystem or {}
    opts.filesystem.use_libuv_file_watcher = false
  end,
}
